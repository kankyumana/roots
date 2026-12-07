// A local stand-in for a family's Apps Script web app, for testing the hosted page.
//   node tests/fake-remote.js 8790   then open docs/index.html?tree=http://localhost:8790/exec
const http = require('http');
const fs = require('fs');
const vm = require('vm');
const { fakeGoogle } = require('./fake-google.js');
const g = fakeGoogle();
g.props.FAMILY_NAME = 'The Remote family';
g.props.FAMILY_CODE = process.env.CODE || '';
const ctx = vm.createContext(Object.assign({ console, Date, JSON, Math }, g, { ContentService: { MimeType: { JSON: 'json' }, createTextOutput: (s) => ({ s, setMimeType() { return this; } }) } }));
vm.runInContext(fs.readFileSync(__dirname + '/../apps-script/Code.gs', 'utf8'), ctx);
http.createServer((req, res) => {
  let body = '';
  req.on('data', (c) => (body += c));
  req.on('end', () => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    if (req.method === 'OPTIONS') { res.statusCode = 403; return res.end('preflight not allowed, like Apps Script'); }
    const out = req.method === 'POST' ? ctx.doPost({ postData: { contents: body } }) : { s: '{}' };
    res.setHeader('Content-Type', 'application/json');
    setTimeout(() => res.end(out.s), 150);
  });
}).listen(+process.argv[2] || 8790);
