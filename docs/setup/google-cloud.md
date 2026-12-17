# Set up Google sign-in (Google Cloud)

Free. About 10–15 minutes. You do this once, in your own Google account; Aidra's code is already waiting for the two values at the end.

Use a laptop if you can: the Google Cloud console is hard to use on a phone. Google renames menu items now and then; if a name below doesn't match exactly, look for the closest one.

## 1. Create the project

1. Go to <https://console.cloud.google.com> and sign in with the Google account that should own Aidra. A business account is best if you have one, because this account will own the app's Google listing.
2. Accept the terms if Google asks.
3. At the top left, click the **project picker** (it may say "Select a project"), then **New project**.
4. Project name: `Aidra`. Leave "Location" as it is. Click **Create**, wait a few seconds, then make sure **Aidra** is selected in the project picker.

## 2. Set up the consent screen (Google Auth Platform)

1. In the search bar at the top, type **Google Auth Platform** and open it. Click **Get started**.
2. **App information**: App name `Aidra`; User support email: your email. Click **Next**.
3. **Audience**: choose **External** (so anyone with a Google account can sign in later). Click **Next**.
4. **Contact information**: your email. Click **Next**.
5. Tick the agreement box, click **Continue**, then **Create**.

## 3. Add yourself as a test user

While the app is in "Testing", only people on this list can sign in (up to 100). This is how the first 10 users will get in, too.

1. In Google Auth Platform, open **Audience**.
2. Under **Test users**, click **Add users**, enter your Gmail address (and any other address you want to test with), and **Save**.

Leave "Publishing status" on **Testing**. We publish only after Google's review, before public launch.

## 4. Create the sign-in client

1. In Google Auth Platform, open **Clients**, then **Create client**.
2. Application type: **Web application**. Name: `Aidra web`.
3. Under **Authorized JavaScript origins**, add both:
   - `https://aidra-one.vercel.app`
   - `http://localhost:3000`
4. Under **Authorized redirect URIs**, add both:
   - `https://aidra-one.vercel.app/api/auth/callback/google`
   - `http://localhost:3000/api/auth/callback/google`
5. Click **Create**. A box shows your **Client ID** and **Client secret**. Keep this box open for the next step (or download the JSON).

Do not send the client secret in chat, email or WhatsApp. It goes only into Vercel.

## 5. Put the two values into Vercel

1. Go to <https://vercel.com>, open the project **aidra**, then **Settings → Environment Variables**.
2. Add `GOOGLE_CLIENT_ID` with the Client ID as the value. Environments: **Production** and **Preview**. Save.
3. Add `GOOGLE_CLIENT_SECRET` with the Client secret as the value. Tick **Sensitive**. Environments: **Production** and **Preview**. Save.
4. Open **Deployments**, click the **⋯** menu on the newest one, and choose **Redeploy**. Settings only take effect on a new deploy.

## 6. Check it works

1. Open <https://aidra-one.vercel.app/sign-in>. You should now see **Continue with Google** instead of "Google sign-in is being set up".
2. Click it, choose the Google account you added as a test user, and allow access.
3. You land on Today with your own name. Open **You**: this browser appears under **Your devices**.
4. Open the site on your phone's browser and sign in there too. Both devices are listed. Approve a card on one, and it disappears on the other within a couple of seconds.

Tell Claude when you've done step 5; it will check the rest with you.

## Later (not now)

- **Calendar and Gmail access** (Phase 1): Aidra will ask for these extra permissions inside the app. Gmail access needs Google's verification and a yearly security assessment before more than 100 people can use it.
- **Own domain**: when Aidra has its own web address, add it to the client's origins and redirect URIs.
