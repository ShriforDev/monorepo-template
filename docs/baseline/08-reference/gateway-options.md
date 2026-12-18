# Gateway Options

They're all a **"front door" program**. It sits in front of your services, takes every request from the internet, and passes it to the right service.

## Options

- **Nginx:** the old, classic web server, used for 20+ years. Very fast and reliable, but you write its config by hand and set up HTTPS certificates yourself (with an extra tool like Certbot).
- **Caddy:** a modern, simple front door. You give it a domain and it sets up HTTPS by itself. Shortest config of all. Rate limiting needs an add-on.
- **Traefik:** a modern front door made for Docker. It gets HTTPS by itself and has routing, login checks, rate limiting and a dashboard built in. A slightly longer config than Caddy, but more features included.
- **Envoy:** a heavy-duty front door built for very large systems (made by Lyft). Extremely fast and powerful, but its config is long and hard. Usually used inside big platforms, not small projects.
- **Kong:** a front door with a "plugin shop" (login, rate limits, logging, and so on). It's built on Nginx and is heavier: it often needs its own database, and some features are paid.
- **ALB (AWS Application Load Balancer):** AWS's managed front door. AWS runs it for you and it spreads traffic across many copies of a service. Costs a fixed amount every month, and we don't use it by default.
- **Own gateway:** a small program you write yourself (e.g. in Go) that does the same job. Full control and follows all our standards, but it's code you maintain.

## Simplest way to remember

| Want | Pick |
|---|---|
| Easy | Caddy |
| More built in | Traefik |
| Huge scale | Envoy |
| Ready plugins | Kong |
| Classic | Nginx |
| AWS manages it | ALB |
| Full control | Own code |
