import test from 'node:test';
import assert from 'node:assert/strict';
import { ActivityType, ButtonStyle, ChannelType, MessageFlags, PermissionFlagsBits as P } from 'discord.js';
import { runCommand,handleInteraction } from '../src/moderation.mjs';
import { registerCommands } from '../src/register.mjs';
import { setReadyPresence } from '../src/presence.mjs';
import { commands } from '../src/commands.mjs';
import { openWarnings } from '../src/storage.mjs';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const allPerms = new Set([P.ManageMessages,P.ModerateMembers,P.ViewChannel,P.ReadMessageHistory]);
const none = new Set();
function fake(command, opts = {}) {
  const calls = [];
  let fetchedMessages = false;
  const actor = { id: 'actor', permissions: opts.actorPerms ?? allPerms, roles: { highest: { comparePositionTo: () => opts.position ?? 1 } } };
  const target = {
    id: opts.targetId ?? 'target', user: { bot: opts.bot ?? false },
    permissions: opts.targetPerms ?? none,
    roles: { highest: {} },
    moderatable: opts.moderatable ?? true,
    timeout: async (...args) => { calls.push(['timeout',...args]); if(opts.timeoutError) throw Error('PRIVATE TOKEN'); }
  };
  const guild = {
    id: opts.guildId ?? 'guild', ownerId: opts.ownerId ?? 'owner',
    members: { fetch: async ({user}) => { if(opts.fetchError) throw Error('member missing'); return user === actor.id ? actor : target; } },
    channels: { fetch: async (id, options) => {
      if(opts.channelFetchError) throw Error('PRIVATE CHANNEL');
      assert.equal(id,channel.id); assert.equal(options.force,true);
      return {...channel, type:opts.currentChannelType ?? channel.type,
        permissionsFor: member => { assert.equal(member.id,actor.id); return fetchedMessages && opts.revokeAfterMessageFetch ? none : (opts.currentChannelPerms ?? member.permissions); }};
    } }
  };
  const optionValues = { confirm: true, count: 5, minutes: 10, reason: 'Repeated disruption', ...opts.values };
  const channel = { id:'channel',type:opts.channelType ?? ChannelType.GuildText,
    messages: { fetch: async ({limit,cache}) => { assert.equal(cache,true); fetchedMessages=true;
      return new Map(Array.from({length:limit},(_,i)=>[String(i+1),{}])); } },
    bulkDelete: async (...args) => { calls.push(['bulkDelete',...args]); return { size:3 }; } };
  const i = {
    commandName: command, user: { id: actor.id },
    guild, isChatInputCommand: () => true, inGuild: () => opts.inGuild !== false,
    memberPermissions: opts.perms ?? allPerms,
    appPermissions: opts.appPerms ?? allPerms,
    channel,
    options: {
      getUser: () => ({id:target.id}),
      getInteger: name => optionValues[name],
      getBoolean: name => optionValues[name],
      getString: name => optionValues[name]
    },
    deferReply: async data => calls.push(['defer',data]),
    editReply: async data => calls.push(['reply',data])
  };
  return { i,calls };
}
async function exercise(name, opts, w) {
  const f=fake(name,opts);
  await runCommand(f.i,w);
  assert.deepEqual(f.calls[0],['defer',{flags:MessageFlags.Ephemeral}]);
  const reply=f.calls.at(-1);
  assert.equal(reply[0],'reply');
  assert.deepEqual(reply[1].allowedMentions,{parse:[],repliedUser:false});
    assert.equal(reply[1].content,undefined);
  const embed=reply[1].embeds[0].toJSON();
  return [embed.description, f.calls.filter(c=>!['reply','defer'].includes(c[0]))];
}

test('slash definitions are guild-only and staff commands specify default permission bits', () => {
  assert.deepEqual(commands.map(c=>c.name),['help','warn','warnings','timeout','purge']);
  assert.ok(commands.every(c=>c.contexts.length===1 && c.contexts[0]===0 && c.integration_types.length===1 && c.integration_types[0]===0));
  for(const name of ['warn','warnings','timeout']) {
    assert.equal(commands.find(c=>c.name===name).default_member_permissions,String(P.ModerateMembers));
  }
  assert.equal(commands.find(c=>c.name==='purge').default_member_permissions,String(P.ManageMessages));
});

test('help is ephemeral and rejects DMs', async () => {
  const f=fake('help');
  await runCommand(f.i,null);
  assert.deepEqual(f.calls.map(c=>c[0]),['defer','reply']);
  assert.deepEqual(f.calls[0][1],{flags:MessageFlags.Ephemeral});
  const reply=f.calls[1][1];
  assert.deepEqual(reply.allowedMentions,{parse:[],repliedUser:false});
  const guide=reply.embeds[0].toJSON();
  assert.equal(guide.title,'Cerberus Moderation');
  assert.equal(guide.url,'https://cerberus-moderation.pages.dev/');
  assert.match(guide.description,/Staff permissions and role hierarchy/);
  const button=reply.components[0].toJSON().components[0];
  assert.equal(button.style,ButtonStyle.Link);
  assert.equal(button.url,guide.url);
  assert.equal(button.custom_id,undefined);
  assert.match((await exercise('help',{inGuild:false},null))[0],/Discord server/);
});

test('warnings persist, are tenant-scoped and return the five newest records',async () => {
  const dir=mkdtempSync(join(tmpdir(),'cerberus-test-'));
  const filename=join(dir,'warnings.sqlite');
  const w=openWarnings(filename);
  try {
    for(let n=0;n<7;n++) {
      const [r]=await exercise('warn',{values:{reason:`Reason ${n}`}},w);
      assert.match(r,/Warning #/);
    }
    await exercise('warn',{guildId:'other',values:{reason:'Private other server'}},w);
    const [r]=await exercise('warnings',{},w);
    assert.match(r,/Reason 6/);
    assert.doesNotMatch(r,/Reason 0|Reason 1|Private other/);
  } finally {w.close();}
  const reopened=openWarnings(filename);
  try {assert.equal(reopened.recent('guild','target').length,5); assert.equal(reopened.recent('other','target').length,1);}
  finally {reopened.close();rmSync(dir,{recursive:true,force:true});}
});

test('every target action enforces permission, current actor hierarchy, and target restrictions', async () => {
  const w=openWarnings();
  try {
    for(const op of ['warn','warnings','timeout']) {
      for(const opts of [
        {perms:none},
        {actorPerms:none},
        {position:0},
        {position:-1},
        {targetId:'actor'},
        {targetId:'owner'},
        {bot:true},
        {targetPerms:new Set([P.Administrator])},
        {fetchError:true}
      ]) {
        const [r,actions]=await exercise(op,opts,w);
        assert.doesNotMatch(r,/Warning #\d+ recorded|Timeout applied/);
        assert.equal(actions.length,0);
      }
    }
    assert.equal(w.recent('guild','target').length,0);
  } finally {w.close();}
});

test('owner may moderate a lower administrator-free member despite role comparison', async () => {
  const w=openWarnings();
  try { const [r]=await exercise('warn',{ownerId:'actor',position:0},w); assert.match(r,/Warning #/); }
  finally {w.close();}
});

test('warn rejects empty, multiline, oversized reason and preserves no state',async()=>{
  const w=openWarnings();
  try{
    for(const value of ['', ' ', 'x'.repeat(161), 'two\nlines']) {
      assert.match((await exercise('warn',{values:{reason:value}},w))[0],/brief reason/);
    }
    assert.equal(w.recent('guild','target').length,0);
  }finally{w.close();}
});

test('warnings escape markdown and never allow pings',async()=>{
  const w=openWarnings();
  try{
    await exercise('warn',{values:{reason:'<@123> **bold** @everyone'}},w);
    const [r]=await exercise('warnings',{},w);
    assert.match(r,/\\<@123\\>/);
    assert.match(r,/\\\*\\\*bold/);
  }finally{w.close();}
});

test('timeout validates range, explicit consent, bot permission and role hierarchy',async()=>{
  for(const opts of [
    {values:{minutes:0}}, {values:{minutes:1441}}, {values:{minutes:1.5}},
    {values:{confirm:false}}, {moderatable:false}, {appPerms:none}
  ]) {
    const [r,calls]=await exercise('timeout',opts,null);
    assert.doesNotMatch(r,/Timeout applied/);
    assert.deepEqual(calls,[]);
  }
  const [r,calls]=await exercise('timeout',{values:{minutes:1}},null);
  assert.match(r,/Timeout applied/);
  assert.deepEqual(calls,[['timeout',60000,'Repeated disruption']]);
});

test('purge checks bounds, permission, text channel and explicit confirmation',async()=>{
  for(const opts of [
    {values:{count:1}},{values:{count:21}},{values:{count:4.5}},
    {values:{confirm:false}}, {appPerms:none},{perms:none}, {channelType:ChannelType.GuildVoice}
  ]){
    const [r,calls]=await exercise('purge',opts,null);
    assert.doesNotMatch(r,/Deleted \d+/);
    assert.equal(calls.length,0);
  }
  const [r,calls]=await exercise('purge',{values:{count:20}},null);
  assert.match(r,/Deleted 3/);
  assert.deepEqual(calls,[['bulkDelete',Array.from({length:20},(_,i)=>String(i+1)),true]]);
});

test('uncertain provider failures do not expose raw errors or claim completion',async()=>{
  const [r,calls]=await exercise('timeout',{timeoutError:true},null);
  assert.match(r,/could not be verified/);
  assert.doesNotMatch(r,/PRIVATE TOKEN|Timeout applied/);
  assert.equal(calls.length,1);
});

test('gateway handles independent servers and denies DMs without changing records',async()=>{
  const w=openWarnings();
  try {
    for(const [guildId,reason] of [['first','first private'],['second','second private']]) {
      const f=fake('warn',{guildId,values:{reason}});
      await handleInteraction(f.i,w);
      assert.match(f.calls.at(-1)[1].embeds[0].toJSON().description,/Warning #/);
    }
    for(const [guildId,expected,excluded] of [['first','first private','second private'],['second','second private','first private']]) {
      const f=fake('warnings',{guildId});
      await handleInteraction(f.i,w);
      assert.match(f.calls.at(-1)[1].embeds[0].toJSON().description,new RegExp(expected));
      assert.doesNotMatch(f.calls.at(-1)[1].embeds[0].toJSON().description,new RegExp(excluded));
    }
    const dm=fake('warn',{guildId:'first',inGuild:false});
    await handleInteraction(dm.i,w);
    assert.match(dm.calls.at(-1)[1].embeds[0].toJSON().description,/Discord server/);
    assert.equal(w.recent('first','target').length,1);
    assert.equal(w.recent('second','target').length,1);
  } finally {w.close();}
});

test('registration targets only the dedicated application global route and never requires a guild ID',async()=>{
  const calls=[];
  const createRest=()=>({setToken(token){calls.push(['token',token]); return this;},
    async put(route,opts){calls.push(['put',route,opts]);}});
  await registerCommands({token:'synthetic',clientId:'123456789012345678',createRest});
  assert.deepEqual(calls,[['token','synthetic'],['put','/applications/123456789012345678/commands',{body:commands}]]);
  await assert.rejects(registerCommands({token:'synthetic',clientId:'invalid',createRest}),/Configuration/);
  assert.equal(calls.length,2);
});

test('ready presence uses the exact help and website text', () => {
  const calls=[];
  setReadyPresence({user:{setPresence: data => calls.push(data)}});
  assert.deepEqual(calls,[{
    status:'online',
    activities:[{name:'/help | https://cerberus-moderation.pages.dev/',type:ActivityType.Playing}],
  }]);
});

test('purge rechecks current actor and channel permissions before deleting',async()=>{
  for(const opts of [
    {actorPerms:none},
    {currentChannelPerms:none},
    {fetchError:true},
    {channelFetchError:true},
    {currentChannelType:ChannelType.GuildVoice},
    {currentChannelPerms:new Set([P.ManageMessages])},
    {revokeAfterMessageFetch:true}
  ]) {
    const [r,actions]=await exercise('purge',opts,null);
    assert.doesNotMatch(r,/Deleted [0-9]/);
    assert.doesNotMatch(r,/PRIVATE CHANNEL/);
    assert.deepEqual(actions,[]);
  }
  const [r,actions]=await exercise('purge',{currentChannelPerms:new Set([P.ManageMessages,P.ViewChannel])},null);
  assert.match(r,/Deleted 3/);
  assert.deepEqual(actions,[['bulkDelete',['1','2','3','4','5'],true]]);
});

test('guardian theme uses profile branding and explicit non-color-only result states', async () => {
  const w=openWarnings();
  const cases=[
    ['help',{},'Cerberus Moderation',0x85f8ce,/Staff permissions/],
    ['warn',{},'Warning recorded',0x5ed6a5,/Warning #/],
    ['warnings',{},'Member warnings',0x4c9d85,/Recent warnings/],
    ['purge',{},'Channel cleanup result',0x5ed6a5,/Deleted 3/],
    ['purge',{values:{confirm:false}},'Action not permitted',0xeac46f,/No messages deleted/],
    ['timeout',{timeoutError:true},'Action could not be verified',0xf18d86,/could not be verified/],
  ];
  try {
    for(const [command,opts,title,color,description] of cases) {
      const f=fake(command,opts); await handleInteraction(f.i,w);
      assert.deepEqual(f.calls[0],['defer',{flags:MessageFlags.Ephemeral}]);
      const payload=f.calls.at(-1)[1];
      assert.deepEqual(payload.allowedMentions,{parse:[],repliedUser:false});
      assert.equal(payload.embeds.length,1);
      const embed=payload.embeds[0].toJSON();
      assert.equal(embed.title,title); assert.equal(embed.color,color); assert.match(embed.description,description);
      assert.equal(embed.author.name,'Cerberus Moderation · Guardian');
      assert.equal(embed.author.icon_url,'https://raw.githubusercontent.com/Cerberus-Bots/Cerberus-Moderation/main/logo.png');
      assert.match(embed.footer.text,/Private response/);
      assert.doesNotMatch(JSON.stringify(embed),/PRIVATE TOKEN/);
      if(command==='help') assert.equal(embed.thumbnail.url,embed.author.icon_url);
      else assert.equal(payload.components,undefined);
    }
  } finally {w.close();}
});
