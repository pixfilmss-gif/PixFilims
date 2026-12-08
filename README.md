# PIX Films website
Prepared for PIX Films by আলোর যাত্রা অফিসিয়াল।

## Run locally
Use Node.js 24.2 or later with built-in SQLite. From this folder run `node server.mjs`. Open http://127.0.0.1:4387/contact.html. Each of the six pages also has a direct HTML URL. The Node service handles static pages, media seeking and inquiry intake without third-party packages.

## Architecture
Six static HTML pages share their existing CSS and media. The Node service exposes the inquiry API and a separate server-rendered admin area. SQLite stores inquiries, short-lived admin credentials and delivery state. The mail worker claims one notification at a time and releases its database lock before contacting SMTP.

## Studio admin
Open `/admin`. The only authorized address is pixfilmss@gmail.com. Configure the same SMTP credentials as the notification worker on the Node service and install Python 3 (or set PIX_PYTHON to its executable). The sign-in code expires after ten minutes and five unsuccessful attempts. Sessions expire after an hour. Signing out immediately revokes the current session. The inbox shows twenty inquiries per page. Set PIX_ORIGIN before serving public traffic so that session cookies require HTTPS.

## Inquiry storage
The first click prepares the inquiry. The second sends it to the studio inbox. A successful response means the server committed the record. On the server, run `node server.mjs --inbox` as the studio operator to read inquiries. The command prints personal information and should run in a private terminal. The default database is private/inquiries.sqlite outside the public directory. Set PIX_DATA to the same absolute private volume for the service, inbox command and notification worker. Restrict that directory to the service account, use encrypted storage and back it up with SQLite's backup facility.

## Email delivery
Use Python 3 and the standard library. Set PIX_SMTP_HOST, PIX_MAIL_FROM, PIX_SMTP_USER and PIX_SMTP_PASSWORD in the host secret store. The worker uses TLS on port 465 by default. Set PIX_SMTP_PORT if required. PIX_MAIL_TO defaults to the studio address shown on the site. Run `python notify.py` from a scheduler every minute. Monitor nonzero exits. Failed submissions to the SMTP server remain queued. A worker interruption after SMTP acceptance and before local confirmation can cause a repeated email with the same Message-ID.

## Production
Run the Node service under a supervised, unprivileged service account. Set PORT as needed and PIX_ORIGIN to the exact public HTTPS origin without a trailing slash. Put a TLS reverse proxy in front, enable compression for text responses and enforce per-client limits there. Keep the application bound to loopback. Configure the proxy to overwrite X-Real-IP with the connection's verified client IP, then set PIX_TRUST_LOCAL_PROXY=1 for the Node service. Enable HSTS at the HTTPS edge once valid certificates and renewals have been verified. Persist the database across releases. Deploy a versioned release directory and switch the service back to the prior one for rollback. Check all six routes, one media range request, then a studio-authorized inquiry through to mailbox receipt before directing public traffic here.

## Design source
The six public pages use the supplied portfolio artwork, navigation, services, showreel and motion code. Public pages carry the client's PIX Films branding. The private operator files identify the delivery team. YouTube and Instagram tiles open their supplied profile artwork. Team cards retain the supplied role and portrait content.

