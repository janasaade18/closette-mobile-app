# Welcome to your Expo app 👋

This is an [Expo](https://expo.dev) project created with [`create-expo-app`](https://www.npmjs.com/package/create-expo-app).

## Get started

1. Install dependencies

   ```bash
   npm install
   ```

2. Start the app

   ```bash
   npx expo start
   ```

In the output, you'll find options to open the app in a

- [development build](https://docs.expo.dev/develop/development-builds/introduction/)
- [Android emulator](https://docs.expo.dev/workflow/android-studio-emulator/)
- [iOS simulator](https://docs.expo.dev/workflow/ios-simulator/)
- [Expo Go](https://expo.dev/go), a limited sandbox for trying out app development with Expo

You can start developing by editing the files inside the **app** directory. This project uses [file-based routing](https://docs.expo.dev/router/introduction).

## Get a fresh project

When you're ready, run:

```bash
npm run reset-project
```

This command will move the starter code to the **app-example** directory and create a blank **app** directory where you can start developing.

### Other setup steps

- To set up ESLint for linting, run `npx expo lint`, or follow our guide on ["Using ESLint and Prettier"](https://docs.expo.dev/guides/using-eslint/)
- If you'd like to set up unit testing, follow our guide on ["Unit Testing with Jest"](https://docs.expo.dev/develop/unit-testing/)
- Learn more about the TypeScript setup in this template in our guide on ["Using TypeScript"](https://docs.expo.dev/guides/typescript/)

## Brand collaborations

Apply `supabase/migrations/20261113_brand_collabs.sql` in the Nest backend repo, then start that API (`npm run start:dev`, port 3000). Brand logins are created by `POST /brands`. The service-role key stays in the backend `.env` and must not be added to this app. Point `EXPO_PUBLIC_API_URL` at the API when Metro cannot see it on the same machine.

Promote your account in the Supabase SQL editor:

```sql
update public.users
set role = 'admin'
where email = 'you@example.com';
```

Sign out and back in. Profile then shows **Manage brands**. Create a brand with an email and temporary password, and share those credentials once. That person signs in and opens **My catalog** to upload products. Everyone else browses them from the Shop tab. A brand only sees and edits its own products. A regular user cannot change their role or call the admin routes.

## Auth email templates (6-digit OTP codes)

Password reset (**Forgot password?**) and email confirmation on sign-up use 6-digit OTP codes instead of deep links so they work reliably in Expo Go and on mobile devices.

In the Supabase Dashboard, open **Authentication → Emails → Templates** and update both templates to include `{{ .Token }}`:

1. **Reset password**: show `{{ .Token }}` clearly as the 6-digit reset code (for example: `Your Closette password reset code is {{ .Token }}.`).
2. **Confirm signup**: show `{{ .Token }}` clearly as the 6-digit verification code (for example: `Your Closette verification code is {{ .Token }}.`).

## Learn more

To learn more about developing your project with Expo, look at the following resources:

- [Expo documentation](https://docs.expo.dev/): Learn fundamentals, or go into advanced topics with our [guides](https://docs.expo.dev/guides).
- [Learn Expo tutorial](https://docs.expo.dev/tutorial/introduction/): Follow a step-by-step tutorial where you'll create a project that runs on Android, iOS, and the web.

## Join the community

Join our community of developers creating universal apps.

- [Expo on GitHub](https://github.com/expo/expo): View our open source platform and contribute.
- [Discord community](https://chat.expo.dev): Chat with Expo users and ask questions.
