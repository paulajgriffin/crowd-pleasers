# Adding a dish from the share sheet (iPhone and iPad)

An Apple Shortcut that puts **Add to Crowd Pleasers** in the share sheet. It opens the
app's new-dish form with the page's link already in it, and the form imports the name,
photo and recipe as if the link had been pasted. Check them and tap **Save**.
(Design 6.6, **From the share sheet**.)

Make it once on one phone, then share it with the others (step 4).

## 1. Create the shortcut

1. Open the **Shortcuts** app and tap **+** (top right).
2. Tap the name at the top, choose **Rename**, and call it `Add to Crowd Pleasers`.
   Choose **Choose Icon** if you like (a fork and knife, terracotta).
3. Tap the **ⓘ** button at the bottom (or the name's menu, then **Details**) and turn on
   **Show in Share Sheet**. Tap **Done**.
4. At the top a **Receive … from Share Sheet** block appears. Tap the blue type list and
   leave only **URLs**, **Safari web pages** and **Text** ticked. Tap the "If there's no
   input" choice and pick **Stop and respond**.

## 2. Add the actions

Search for each action in the bar at the bottom and tap it to add it, in this order:

1. **Get URLs from Input**. It fills in "Shortcut Input" by itself.
2. **Get Item from List**. Set it to **First Item** of **URLs**.
3. **URL Encode**. Set it to **Encode** **Item from List**.
4. **Text**. Type your address followed by `/dishes/new?link=`, then tap **URL Encoded
   Text** above the keyboard to drop it at the end:

   ```
   https://<your hostname>/dishes/new?link=[URL Encoded Text]
   ```

   Use the same hostname you open the app with (the Cloudflare address), not
   `localhost` or a `192.168…` address.
5. **Open URLs**. It fills in "Text" by itself.

Tap **Done**.

## 3. Use it

On a recipe page in Safari (or in any app that shares a link), tap **Share**, then
**Add to Crowd Pleasers**. The first time, find it under **Edit Actions…** at the bottom of
the share sheet and add it to your favourites so it sits near the top.

The app opens on **New dish** with "Looking up the recipe page…" under the link, then the
name, photo and recipe. Nothing is saved until you tap **Save**; **Cancel** leaves
without a dish. If a dish already has that name, the form says so, as it does for a pasted
link.

If Cloudflare Access asks you to sign in first, sign in; it then goes on to the form.

## 4. Put it on the other phones

In the Shortcuts app, press and hold the shortcut, choose **Share**, then **Copy iCloud
Link**, and send the link to the others. Opening it on their phone offers **Add
Shortcut**. Then do step 3's "first time" part on each phone.

## When something is off

- **The form opens empty.** The shortcut sent no link. Check that action 1 is **Get URLs
  from Input** and that the Text action ends in `?link=` followed by **URL Encoded Text**.
- **It opens the Plan, or a "page not found".** The hostname in the Text action is wrong
  or has a typo.
- **The link is there but nothing is imported.** The site refuses the app's server (design
  section 9, **Sites that refuse the server**: NYT Cooking, Serious Eats and a few others).
  Type the name and save; the link is kept. Later, on a computer, open the link from the
  dish's page and press the bookmark from the Household page: it fills in that same dish.
  Or copy the recipe's text from the page into the recipe box.
