# CommerceIQ — Executive BI Suite

A full-stack executive business intelligence and operations platform designed for large-scale e-commerce datasets (Olist Brazilian E-Commerce lakehouse) with live Cloud Firestore synchronization, Power BI live feeds, and a specialized Six-Agent AI workflow.

---

## 🚀 Quick Deploy from GitHub

This repository is configured for zero-config deployment on any Node.js or Docker platform.

### Option 1: Render (Free Web Service)

1. Push or sync this repository to your **GitHub** account.
2. Go to [Render Dashboard](https://dashboard.render.com/) and click **New > Web Service**.
3. Select your repository from GitHub.
4. Configure the settings:
   - **Environment:** `Node`
   - **Build Command:** `npm install && npm run build`
   - **Start Command:** `npm start`
5. *(Optional)* In **Environment Variables**, add `GEMINI_API_KEY` if you want to use the server-side AI Business Assistant.
6. Click **Deploy Web Service** — Render automatically sets `$PORT` and your dashboard goes live with an HTTPS URL.

---

### Option 2: Railway

1. Go to [Railway](https://railway.app/) and click **New Project > Deploy from GitHub Repo**.
2. Select this repository. Railway automatically detects the project configuration and `Dockerfile`.
3. *(Optional)* Add the `GEMINI_API_KEY` variable under **Variables**.
4. Click **Deploy** — your app is live in seconds with automatic CI/CD on every GitHub push.

---

### Option 3: Docker / Cloud Run / Any VPS

Run anywhere with Docker:

```bash
# 1. Build the production image
docker build -t commerceiq .

# 2. Run the container
docker run -d -p 3000:3000 \
  -e GEMINI_API_KEY="your-gemini-key" \
  --name commerceiq-app commerceiq
```

Open `http://localhost:3000` in your browser.

---

## 💻 Local Development

```bash
# 1. Install dependencies
npm install

# 2. Start dev server (Express + Vite on port 3000)
npm run dev

# 3. Build production bundle
npm run build

# 4. Run production server
npm start
```

---

## 📊 Features & Architecture

- **7 Signature BI Views**:
  1. **Executive Overview**: Total revenue, orders, AOV, freight, fulfillment rate, sentiment split, dual-axis momentum, and state treemap.
  2. **Sales & Operations**: Period filtering, category bubble scatter, top N category ranking, and state bar chart.
  3. **Customer Intelligence**: RFM segmentation matrix, K-means silhouette selection curve, and retention heatmap.
  4. **Review Intelligence**: 99,224 original review audit, 23-month sentiment trends, top 20 Portuguese negative terms, and searchable review feedback.
  5. **AI Business Assistant**: Server-side six-agent graph (Router, SQL Analyst, Review RAG, Insight, Validator, Report) powered by Gemini.
  6. **Agent Control Room**: Visual execution trace, routing paths, and Firestore `/agentLogs`.
  7. **System & Data**: Service port status, 31-dataset lakehouse registry, Parquet CSV export upload with permanent Cloud Firestore sync, and Power BI Connector pack.
- **Combined | Historical | Live**: Toggle between historical Olist parquet benchmarks and live Firestore database streams on every view.
- **Power BI Live Connector**: Direct Power Query (M) script and DAX measures pack for instant Power BI Desktop integration.

---

## ⚙️ Environment Variables

| Variable | Required | Description |
|---|---|---|
| `PORT` | Optional | Web server port (defaults to `3000` locally, set automatically by cloud hosts). |
| `NODE_ENV` | Optional | Set to `production` when serving compiled `dist/` bundle. |
| `GEMINI_API_KEY` | Optional | API key for Gemini server-side AI Business Assistant calls. |
