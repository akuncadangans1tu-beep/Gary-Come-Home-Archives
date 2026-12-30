import test from 'node:test';
import assert from 'node:assert/strict';
import { parseVTT, httpsURL } from '../api.js';

test('empty subtitles are optional',()=>assert.deepEqual(parseVTT(''),[]));
test('parse minutes, hours, identifiers and CRLF',()=>{
 const result=parseVTT('WEBVTT\r\n\r\nfirst\r\n00:01.000 --> 00:02.500\r\nHello\r\nworld\r\n\r\n01:00:00.000 --> 01:00:03.000 align:start\r\nLater\r\n');
 assert.equal(result.length,2);assert.equal(result[0].start,1);assert.equal(result[0].end,2.5);assert.equal(result[0].text,'Hello\nworld');assert.equal(result[1].start,3600);
});
test('strip subtitle markup rather than execute HTML',()=>{
 assert.equal(parseVTT('WEBVTT\n\n00:00.000 --> 00:01.000\n<b>Hello</b><img src=x onerror=alert(1)>')[0].text,'Hello');
});
test('skip NOTE blocks',()=>assert.equal(parseVTT('WEBVTT\n\nNOTE a comment\nIgnored\n\n00:00.000 --> 00:01.000\nYes')[0].text,'Yes'));
test('reject invalid timing and formats',()=>{
 for(const s of ['no header','WEBVTT\n00:00.000 --> 00:01.000\nMissing separator','WEBVTT\n\n00:02.000 --> 00:01.000\nNo','WEBVTT\n\n00:00.000 --> 00:61.000\nNo','WEBVTT\n\nuntimed text'])assert.throws(()=>parseVTT(s));
});
test('allow HTTPS only, without credentials',()=>{
 assert.equal(httpsURL('javascript:alert(1)'), '');assert.equal(httpsURL('http://example.com/x'),'');assert.equal(httpsURL('https://user:pass@example.com/x'),'');assert.equal(httpsURL('https://example.com/a.opus'),'https://example.com/a.opus');
});
