import express from 'express';

const app = express();
app.use(express.urlencoded({ extended: false }));

const CTA_LABEL = 'Sign up';
let signups = 0;

function page(body) {
  return `<!doctype html>
<html lang="en">
  <head><meta charset="utf-8"><title>Launchpad</title></head>
  <body>
    <main>${body}</main>
  </body>
</html>`;
}

app.get('/', (req, res) => {
  res.send(
    page(`
      <h1>Launchpad</h1>
      <p>Plan your product launch in one place.</p>
      <form method="post" action="/signup">
        <input type="email" name="email" placeholder="you@example.com">
        <button type="submit" id="cta">${CTA_LABEL}</button>
      </form>`)
  );
});

app.post('/signup', (req, res) => {
  signups += 1;
  res.send(page(`<h1>Thanks for signing up!</h1><p><a href="/">Back</a></p>`));
});

app.get('/health', (req, res) => res.json({ ok: true, signups }));

const port = Number(process.env.PORT ?? 3000);
const server = app.listen(port, () => console.log(`Launchpad listening on ${port}`));

process.on('SIGTERM', () => {
  server.close(() => process.exit(0));
});
