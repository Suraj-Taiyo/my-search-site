CREATE TABLE IF NOT EXISTS pages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  url TEXT NOT NULL,
  snippet TEXT NOT NULL,
  keywords TEXT NOT NULL DEFAULT ''
);

INSERT INTO pages (title, url, snippet, keywords) VALUES
  ('Cloudflare Pages Docs', 'https://developers.cloudflare.com/pages/', 'Deploy fast, full-stack websites directly from your Git repository with global CDN and HTTPS.', 'hosting cdn deploy free cloudflare'),
  ('Cloudflare D1 Database', 'https://developers.cloudflare.com/d1/', 'Serverless SQLite database built for Cloudflare Workers and Pages Functions.', 'database sql sqlite storage free'),
  ('GitHub Docs', 'https://docs.github.com/', 'Host source code, collaborate with teams, and automate deployments with Git.', 'git repo code version control'),
  ('MDN Web Docs', 'https://developer.mozilla.org/', 'Comprehensive documentation for HTML, CSS, JavaScript, and modern web APIs.', 'html css javascript frontend web'),
  ('SQLite Documentation', 'https://www.sqlite.org/docs.html', 'Lightweight, reliable SQL database engine powering D1 and millions of apps.', 'sql query database index');
