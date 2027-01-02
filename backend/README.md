# Agro Dwar backend

NestJS, Prisma and PostgreSQL. So far: OTP login, profile, addresses, the catalog of
services, products and machines, and an admin panel to change it.

## Run it

```
npm install
npm run db      # first terminal: the database, leave it open
npm run dev     # second terminal: the server, restarts on every change
```

- API: http://localhost:4000/v1
- Try every call in the browser: http://localhost:4000/docs
- `npm test` runs the tests on a separate database that is deleted afterwards.

`npm run db` starts a PostgreSQL that belongs to this folder (port 5440, data in
`.pgdata`) and creates `.env` the first time. To use another PostgreSQL, change
`DATABASE_URL` in `.env`.

## Use it from the phone app

The app calls `http://localhost:4000` (see `API_URL` in `app/src/api.ts`). With the phone
connected (USB or Wi-Fi debugging), send that port to this computer. Do it again after
every reconnect:

```
adb reverse tcp:4000 tcp:4000
```

## Calls

| Call | What it does |
|---|---|
| `POST /v1/auth/otp` | Sends an OTP to a mobile number |
| `POST /v1/auth/verify` | Checks the OTP; gives `token` and `me`; `me.name` is null for a new customer |
| `POST /v1/auth/logout` | Ends this login |
| `GET /v1/catalog` | Services, products and machines on sale (no login) |
| `GET /v1/me` | Profile and addresses |
| `PUT /v1/me/profile` | Name and account kind |
| `POST /v1/me/addresses` | Adds an address and uses it |
| `PUT /v1/me/addresses/:id/default` | Uses this address |
| `DELETE /v1/me/addresses/:id` | Removes an address |

Send the token as `Authorization: Bearer <token>`. Errors have a `message` that
can be shown to the user.

## Admin panel

The web pages are in `../frontend`; the server shows the built ones. Once:

```
npm --prefix ../frontend install
npm run admin:build
npm run admin:create     # asks for an email and a password (10 letters or more)
```

`admin:create` needs the database, so keep both terminals from "Run it" open and use a third one.
Then open http://localhost:4000/admin. Running `admin:create` again with the same email
sets a new password and ends the old logins. After changing the code in `frontend/`, run
`admin:build` again.

Items are hidden, not deleted, because bookings point to them. Added photos are kept in
`uploads/`; include that folder in backups, or move it to cloud storage before going live.

Online payment works when both `RAZORPAY_` keys are set in `.env`; keys that start with `rzp_test_`
move no real money. The server makes the order and asks Razorpay itself whether it was paid, also
every minute for payments of the last day, so the app is never trusted. Cash, refunds and payouts
are only written down in the panel. Notices appear under
Updates in the app; phones do not ring.

`npm run seed` adds the starting catalog and never overwrites changes (`npm run dev` runs
it too). `npm run studio` opens all tables in the browser.

The map in the app finds addresses through this server (`/v1/maps/...`), which asks Google with
`MAPS_API_KEY`. A customer can ask 200 times a day and all together 3000 times (`MAPS_PER_USER_DAY`,
`MAPS_PER_DAY`). On the server `deploy/maps-key.sh` saves the key. It should be a key of its own: only
Geocoding API and Places API (New), and only for the server's IP addresses. The key in the app
(`app/android/maps.properties`) only draws the map: allow it nothing but Maps SDK for Android.

## Change the database

Edit `prisma/schema.prisma`, then run `npx prisma migrate dev --name what-changed`.

## Before going live

- No SMS gateway is connected: in development the OTP is always 1234. With
  `NODE_ENV=production` the server refuses to start until `src/auth/sms.service.ts`
  has a real gateway.
- Behind a proxy, set Express `trust proxy`, or all users share one request limit.
- Never commit `.env`; this repository is public.

## Neon

Put the connection string of the Neon branch into `backend/.env.neon` as `DATABASE_URL='...'`; git ignores
that file. `npm run neon -- dev` then runs the server on that database, `npm run neon -- admin:create`
makes an admin there. Without `neon` every command uses the database on this computer.

## On the server

The admin panel runs at https://agrototal.in/admin/. Everything is in `/opt/agroDwar`:
`backend/` (`dist`, `package.json`, `package-lock.json`, `node_modules`), `frontend/admin/` (the
built panel) and `backend.env` (`DATABASE_URL` and `OTP_SECRET`, readable by root only).
The service and the nginx site are in `deploy/`.

To update it: `npm run build` and `npm run admin:build` here, copy `dist` and
`../frontend/dist` over, run `npm ci --omit=dev --ignore-scripts` there if the packages
changed, then `systemctl restart agrodwar`. Run new migrations first, with `npm run neon -- migrate`.

Only the admin calls are open to the internet. Customers cannot log in there until an SMS
gateway is added in `src/auth/sms.service.ts`.
