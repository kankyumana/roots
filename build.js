// Builds the two files you paste into Apps Script, and the GitHub Pages demo.
//   node build.js
const fs = require('fs');
const path = require('path');
const src = (f) => fs.readFileSync(path.join(__dirname, 'src', f), 'utf8');
const html = src('shell.html')
  .replace('/*@@CSS@@*/', () => src('app.css'))
  .replace('/*@@CONFIG@@*/', () => src('config.js'))
  .replace('/*@@CORE@@*/', () => src('core.js'))
  .replace('/*@@NEWS@@*/', () => src('newsletter.js'))
  .replace('/*@@SAMPLE@@*/', () => src('sample.js'))
  .replace('/*@@APP@@*/', () => src('app.js'));
// Apps Script treats "<?" as template code, so the page must never contain it.
if (html.includes('<?')) throw new Error('Index.html must not contain "<?"');
if (/<\/script>/i.test(src('core.js') + src('app.js') + src('sample.js') + src('newsletter.js'))) throw new Error('A script contains </script>');
const gs = '// Built from src/core.js and src/server.gs by build.js. Edit those, then run: node build.js\n\n' + src('core.js') + '\n\n' + src('newsletter.js') + '\n\n' + src('server.gs');
fs.mkdirSync(path.join(__dirname, 'apps-script'), { recursive: true });
fs.mkdirSync(path.join(__dirname, 'docs'), { recursive: true });
fs.writeFileSync(path.join(__dirname, 'apps-script', 'Index.html'), html);
fs.writeFileSync(path.join(__dirname, 'apps-script', 'Code.gs'), gs);
fs.writeFileSync(path.join(__dirname, 'docs', 'index.html'), html);
// the mailer that sends newsletters for trees Roots keeps (its own Apps Script project)
const mailer = '// Built from src/core.js, src/newsletter.js and src/mailer.gs by build.js.\n\n' + src('core.js') + '\n\n' + src('newsletter.js') + '\n\n' + src('mailer.gs');
fs.mkdirSync(path.join(__dirname, 'mailer'), { recursive: true });
fs.writeFileSync(path.join(__dirname, 'mailer', 'Code.gs'), mailer);
console.log('Built apps-script/Code.gs (' + gs.length + ' chars), apps-script/Index.html and docs/index.html (' + html.length + ' chars)');
