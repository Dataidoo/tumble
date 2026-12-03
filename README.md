# Tumble

A rock tumbling log that works offline and installs on your phone as an app (PWA).

## Features
- **Before and After photo sections.** Add as many photos as you like to each one. The first photo is the cover, and you can tap ★ to make any photo the cover (a group shot works well).
- **Cards** show the before cover and the after cover side by side, with a photo count for each.
- **Compare** shows before photos on top and after photos below (side by side when the phone is turned sideways). Each side has its own arrows, or swipe. With *Match ID #* on, the other side jumps to the photo of the same rock.
- Tap any photo to open it full screen and swipe through that section.
- **New batch** uses the camera; each tap adds another before photo. **Edit** lets you upload several files at once or use the camera, for both sections, and remove any photo.
- **ID # per rock:** every photo has its own ID # box, so you can link it to your sample app. ID #s show on the photos and can be searched.
- **Batch fields:** name, rock type, qty rocks, grit #, notes.
- **Tumble time:** type the hrs and tap Add. Tumble adds up the hours and shows them as days. You can edit or delete any entry.
- **Backup** (top-right button): download a single `.json` file with every batch, time entry and photo, and restore it on any device.

## Deploy with GitHub Pages
1. Push these files to the root of your `tumble` repo.
2. On GitHub, open the repo and go to **Settings → Pages**. Set Source to *Deploy from a branch*, choose `main` and `/ (root)`, then save.
3. Open `https://<your-username>.github.io/tumble/` on your phone.
   - **iPhone (Safari):** Share → *Add to Home Screen*
   - **Android (Chrome):** ⋮ → *Install app*

The camera and installing the app need HTTPS. GitHub Pages provides it.

## Notes
- Your data is stored on the device (IndexedDB), not on GitHub. Make backups regularly, especially before clearing browser data or switching phones.
- Photos are resized to 1600px JPEG to save space.
- If you change any files, bump `CACHE` in `sw.js` (e.g. `tumble-v2`) so installed copies update.

## Files
```
index.html            app page
styles.css            styling
app.js                app logic and storage
sw.js                 service worker (offline)
manifest.webmanifest  install info
icons/                app icons
```
