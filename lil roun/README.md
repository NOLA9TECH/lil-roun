# Lil Roun - Standalone Watch App

Lil Roun is a fully "unlocked" AI companion designed specifically for the Samsung Galaxy Watch 6. It runs as a **Progressive Web App (PWA)**, meaning it installs directly onto your watch, works with its independent LTE/WiFi connection, and can access phone functions.

## Features
*   **Standalone**: Runs without your phone nearby (requires LTE/WiFi on watch).
*   **Full Access**: Can trigger Phone calls, Messages, and check Battery/Location.
*   **Offline Shell**: Loads instantly even with spotty connection.
*   **Visuals**: 3D Animated faces optimized for circular screens.

## Installation on Samsung Watch 6

You do not need an APK file. Follow these steps to install it as a native app:

1.  **Deploy**: Host this code using Vercel (instructions below).
2.  **Open Browser**: On your Watch, open **Samsung Internet**.
3.  **Navigate**: Go to your hosted URL (e.g., `https://lil-roun.vercel.app`).
4.  **Install**:
    *   Scroll to the very bottom of the page OR open the browser menu (swipe up/tap menu icon).
    *   Look for an option that says **"Install App"** or a **(+)** icon in the address bar.
    *   If not visible immediately, tap **"Add page to"** -> **"Home screen"**.
5.  **Use**: Lil Roun will now appear in your Watch's main **App Drawer**. Tap it to launch in full-screen standalone mode.

---

## Deployment Guide (Vercel)

This is the best option for speed and reliability.

### 1. Push to GitHub
1.  Create a new repository on [GitHub](https://github.com) named `lil-roun`.
2.  Run these commands in your project folder:
    ```bash
    git init
    git add .
    git commit -m "Ready for deploy"
    git branch -M main
    # Replace the URL below with your actual GitHub repo URL
    git remote add origin https://github.com/YOUR_USERNAME/lil-roun.git
    git push -u origin main
    ```

### 2. Deploy on Vercel
1.  Go to [vercel.com](https://vercel.com) and login with GitHub.
2.  Click **Add New...** -> **Project**.
3.  Import your `lil-roun` repository.
4.  **IMPORTANT**: Expand the **Environment Variables** section.
    *   **Key**: `API_KEY`
    *   **Value**: `AIzaSy...` (Your actual Google Gemini API Key)
    *   Click **Add**.
5.  Click **Deploy**.

---

## Development (Local)

1.  `npm install`
2.  Create a `.env` file with `API_KEY=your_key`
3.  `npm run dev`
4.  Access via `http://localhost:5173`
