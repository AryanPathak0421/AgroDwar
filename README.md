# Agro Dwar

| Folder | What it is |
|---|---|
| `app/` | The phone app for customers (React Native) |
| `backend/` | The server and its database: [how to run it](backend/README.md) |
| `frontend/` | The admin panel (website); the server shows it at `/admin` |

Each folder has its own `package.json`: run `npm install` in the one you work on.

Build the Android app:

```
cd app
npm install
cd android
./gradlew assembleRelease
```
