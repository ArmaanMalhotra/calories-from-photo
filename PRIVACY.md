# Privacy Policy (draft)

*Draft for the open-source release. Have it reviewed before publishing on the App Store.*

## What the app stores, and where
Everything is stored **only on your iPhone**, in the app's private storage:
- your profile (sex, age, height, weight, activity level, goal) and daily targets;
- your food log, including meal photos you choose to save;
- weights you log on the Progress tab.

**Website version:** the same data is stored in your browser's own storage on that device (IndexedDB), and your AI key in the browser's localStorage. It isn't sent to the website's host (GitHub Pages serves the app's files and never sees your data). Anyone using your browser profile could see it, so avoid shared computers. Clearing your browser's site data erases it. A copy you save from Settings holds your meals, photos, weights and target (never your AI key), unencrypted, so keep the file somewhere private. Pictures you make to share are drawn on your device and go only where you send them. They never include your weight, and leave out details hidden in photos, such as where they were taken.

There are **no accounts, no cloud database, no analytics, no advertising and no tracking**. The developers never receive your profile or food log.

## What leaves your phone
**On the website, by default, your photos and meal descriptions are never sent anywhere.** Photos are recognised, nutrition labels are read, and foods are looked up, inside your browser. The photo recogniser (about 59 MB) and the label reader (about 17 MB) are each downloaded from this website the first time you use them. If this website can't supply it, the missing parts come from the model's original host, Hugging Face, which then sees your internet address as any website does. No photo or other information is sent. 

**If you use the microphone** to say what you ate, your browser turns the sound into text. Most browsers send the sound to the company that makes them, such as Google or Apple, to do it, under that company's privacy policy. The app asks before the first time. The app itself receives only the words.

The rest of this section applies only if you choose an online AI service in Settings.

When you scan or describe a meal, or photograph a nutrition label, the app sends **only that photo and any note you type** to the AI service you picked in Settings:

- **Free AI (not switched on yet, and hidden in the app until it is):** the photo and note go to this project's small server (a Cloudflare Worker), which adds the project's shared key and passes them straight on to [Groq](https://groq.com/privacy-policy/). The server doesn't store or log photos or notes. To share out the free scans fairly, it counts scans per day using a random ID the app makes up and your internet address, both scrambled (hashed) before they're counted; the counts are deleted the next day.
- **Your own key** (Gemini, Claude or OpenAI): sent directly to that company using your key. Our server isn't involved.
- Google (Gemini): [privacy policy](https://policies.google.com/privacy). On Google's free tier, Google may use what you send to improve its products.
- Anthropic (Claude): [privacy policy](https://www.anthropic.com/legal/privacy)
- OpenAI: [privacy policy](https://openai.com/policies/privacy-policy)

Your profile, goals and food history are **never** sent. The app asks for your explicit consent before the first photo is sent, and you can withdraw consent in Settings.

If you add your own API key, it's stored in the iOS Keychain (or the browser's storage on the website version) and sent only to the provider it belongs to.

When you scan a barcode, **only the barcode number** is sent to [Open Food Facts](https://world.openfoodfacts.org/privacy) to look up the product. No key, account or personal information is involved. Product photos shown for barcode items are loaded from Open Food Facts.

## Deleting your data
Settings → **Delete all my data** erases your profile, food log and weights from the phone. Deleting the app also removes everything.

## Health disclaimer
Calorie and nutrient figures are AI estimates and can be 20–40% off. The app is not a medical device and doesn't give medical advice.
