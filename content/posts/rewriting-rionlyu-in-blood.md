---
title: Rewriting rionlyu.com in Blood
slug: rewriting-rionlyu-in-blood
date: 2026-12-23
summary: Two containers sent the same headers. Only one should have reached the blog.
draft: false
---

The most useful test in this rewrite returned no HTTP status at all. `curl` printed `000` and reported a connection reset. A second container sent the same request and got `200 OK`.

The difference was which container opened the socket.

## Where the client address went

The [Go version](https://github.com/Rionlyu/rionlyu-tech-blog/tree/27eeec5e5bb2197781778c3cefe77419771af5ae) had a small piece of middleware that looked at `RemoteAddr` before reading `X-Forwarded-For`. The blog sits behind a tunnel. If the connection came from the tunnel, the server could use the forwarded address to rate-limit contact submissions. Otherwise the header was just a string somebody had sent.

In [Blood 0.0.19](https://github.com/anomalyco/blood/releases/tag/v0.0.19), the HTTP handler gets a [request and some metadata](https://github.com/anomalyco/blood/blob/v0.0.19/pkg/http/server/exchange.blood). The metadata includes a connection ID. It doesn't include the address of the other end of the connection.

I could have keyed the limiter by connection ID. That would have given someone a fresh allowance every time they opened a new connection. It would also have put visitors sharing a proxy connection in the same bucket.

The check belongs a little earlier. Blood lets the application supply a layer for the network service. The blog uses one to check the peer while it still has the accepted socket. The production container admits the configured proxy and its own loopback health probe. It closes other connections before the HTTP handler reads a header.

That last exception matters. This setup assumes a private container network namespace. I wouldn't use the same rule for a process listening on a shared host where other users can connect over loopback.

## A test with two peers

On an isolated Docker network, I gave one container the address configured for the proxy. The other got a different address. Both sent the same request:

```http
GET / HTTP/1.1
Host: example.test
X-Forwarded-Proto: https
```

The first got the page. The second got the reset. A separate request from inside the blog container to `/healthz` returned `ok`.

A unit test that swaps the value of `X-Forwarded-For` can't tell me whether the server checked the socket. Moving the request to another container can.

## What the rewrite kept

The application code moved from Go to Blood. The articles are still Markdown. At startup the server builds a snapshot of the writing index, articles, project page and feeds. Fetching an article doesn't parse Markdown. It selects a representation and checks the corresponding `ETag`.

The contact form has a different constraint. It sends a message to an HTTPS webhook. The browser should see the thank-you message only after the provider accepts the request. A timeout is ambiguous: the provider could have accepted the message just before the connection failed. The form can't promise delivery in that case.

Blood's [security policy](https://github.com/anomalyco/blood/blob/v0.0.19/.github/SECURITY.md) warns against using its own cryptography and TLS in production. Cloudflare handles incoming HTTPS, but it doesn't make the outgoing webhook request. The server uses libcurl for that request and OpenSSL for the form token. The existing browser code still handles the title effect and the duck that appears after a successful submission.

There was no performance problem to solve here. The interesting part of replacing a small Go server was finding out which assumptions had been hidden in an ordinary request object. One of them was sitting in `RemoteAddr`.
