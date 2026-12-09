/*
 * The Roots mailer. Sends the monthly newsletter and the "any news?" email for family trees
 * that Roots keeps (Supabase). The database calls this web app on the 24th and on the 1st.
 * Set up: Project Settings → Script properties → SECRET (the same word saved in roots_settings),
 * then Deploy → New deployment → Web app, Execute as Me, Who has access Anyone.
 */
function doGet() { return ContentService.createTextOutput('The Roots mailer is running.'); }
function doPost(e) {
  var b = {};
  try { b = JSON.parse(e.postData.contents); } catch (err) { return out_({ ok: false, error: 'Bad request.' }); }
  var secret = PropertiesService.getScriptProperties().getProperty('SECRET');
  if (!secret || b.secret !== secret) return out_({ ok: false, error: 'Wrong secret.' });
  var now = new Date();
  var call = b.kind === 'call';
  var month = new Date(now.getFullYear(), now.getMonth() + (call ? 1 : 0), 1);
  var inline = {}, k = 0;
  var news = (b.news || []).map(function (n) {
    return { who: n.who, text: n.text, person: n.person, images: (n.images || []).map(function (im) {
      if (!im || !im.b64) return '';
      var cid = 'p' + (k++); inline[cid] = Utilities.newBlob(Utilities.base64Decode(im.b64), im.mime || 'image/jpeg', cid + '.jpg');
      return 'cid:' + cid;
    }).filter(Boolean) };
  });
  var sent = 0;
  (b.emails || []).forEach(function (email) {
    var o = { family: b.family || 'Our family', month: month, news: news, link: b.link, unsub: b.unsub ? b.unsub + encodeURIComponent(email) : '' };
    var m = call ? RootsNews.newsCall(b.data || { people: {}, links: {} }, o) : RootsNews.newsletter(b.data || { people: {}, links: {} }, o);
    try { GmailApp.sendEmail(email, m.subject, m.subject, { htmlBody: m.html, inlineImages: call ? {} : inline, name: (b.family || 'Your family') + ' on Roots' }); sent++; } catch (err) { /* one bad address should not stop the rest */ }
  });
  return out_({ ok: true, sent: sent });
}
function out_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
