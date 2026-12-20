# Setup: what you need to do

You don't need to write code. Here are the few things Claude can't do for you. It takes about 5 minutes.

## 1. Install Expo Go on your iPhone (free)
App Store → search **"Expo Go"** → install. This app runs our app on your phone while we build it, with no Apple developer account and no Xcode.

## 2. Start the app on your Mac
In Finder, open the project folder (`Cal AI` on your Mac, or `calories-from-photo` if you downloaded it from GitHub) and **double-click `Start App.command`**.
- A Terminal window opens and, after a few seconds, shows a **QR code**.
- The first time, macOS may ask whether to open it. Click **Open**. If it's blocked, right-click the file and choose **Open**.

## 3. Open it on your iPhone
- Make sure your iPhone and Mac are on the **same Wi-Fi**.
- Open the iPhone **Camera** app, point it at the QR code, and tap the **"Open in Expo Go"** banner.
- If it can't connect (common on school or office Wi-Fi), close the Terminal window, then ask Claude to start it in **tunnel mode**.

## 4. Get a free Gemini API key
1. Go to **https://aistudio.google.com/apikey** and sign in with a Google account.
2. Click **"Create API key"** and copy it.
3. In the app: **Settings** tab → paste the key → **Save key** → **Test**. You should see "It works!".

**Keep the key private.** Don't post it anywhere or put it in code files. The app stores it in your iPhone's Keychain.

> On Google's free tier, Google may use what you send to improve its products. That's fine for testing with your own meals. For real users later, a paid key costs about $1 per 1,000 scans.

## 5. Try it
Tap **＋ Log a meal** → take a photo of some food → **Estimate calories** → answer any quick questions → check the grams → **Save meal**.

When you're done, close the Terminal window to stop the server.

---

## Later
- **GitHub account** (free, https://github.com): needed when we publish the open-source code.
- **Apple Developer Program** ($99/year): needed for Apple Health, home-screen widgets, TestFlight and the App Store.
- **Xcode** (optional): needs macOS Tahoe 26.6+ and about 40 GB free disk. Not required — everything above works without it.

## Troubleshooting
| Problem | Fix |
|---|---|
| "Node.js isn't installed" | Ask Claude to reinstall it (we used nvm; nothing needs your password). |
| QR code opens but loads forever | Different Wi-Fi networks, or a VPN is on. Use tunnel mode. |
| "Project is incompatible with this version of Expo Go" | Update Expo Go from the App Store; we use the latest Expo SDK (58). |
| "Your API key was rejected" | Re-copy the key from AI Studio and paste it again in Settings. |
| "Too many requests / free quota used up" | Free tier limits; wait a minute, or switch model in Settings. |
