const crypto = require('crypto');
module.exports = async (req, res) => {
  const { ADMIN_PASSWORD: pass, GITHUB_TOKEN: token, GITHUB_REPO: repo, GITHUB_BRANCH: branch = 'main' } = process.env;
  const fail = (s, error) => res.status(s).json({ error });
  if (req.method !== 'POST') return fail(405, 'Method not allowed');
  if (!pass || !token || !repo) return fail(500, 'Set ADMIN_PASSWORD, GITHUB_TOKEN and GITHUB_REPO in Vercel, then redeploy.');
  const hash = s => crypto.createHash('sha256').update(String(s)).digest();
  const { password, action, content, data, ext } = req.body || {};
  if (!crypto.timingSafeEqual(hash(password), hash(pass))) {
    await new Promise(r => setTimeout(r, 1500));
    return fail(401, 'Wrong password');
  }
  const gh = async (path, opt = {}) => {
    const r = await fetch(`https://api.github.com/repos/${repo}/contents/${path}${opt.method ? '' : '?ref=' + branch}`, {
      ...opt, headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', 'User-Agent': 'mbdc' } });
    if (!r.ok) throw new Error(`GitHub error ${r.status}. Check the token, repo name and branch.`);
    return r.json();
  };
  const put = (path, base64, sha) => gh(path, { method: 'PUT', body: JSON.stringify({ message: 'Update ' + path, content: base64, sha, branch }) });
  try {
    if (action === 'upload') {
      if (!['webp', 'png', 'jpeg'].includes(ext) || !data) return fail(400, 'Unsupported image');
      const path = `images/${Date.now()}.${ext}`;
      await put(path, data);
      return res.json({ path: '/' + path });
    }
    const file = await gh('content.json');
    if (action === 'load') return res.json({ content: JSON.parse(Buffer.from(file.content, 'base64').toString()) });
    if (action !== 'save' || !content) return fail(400, 'Nothing to save');
    await put('content.json', Buffer.from(JSON.stringify(content, null, 1)).toString('base64'), file.sha);
    res.json({ ok: true });
  } catch (e) { fail(500, e.message); }
};
