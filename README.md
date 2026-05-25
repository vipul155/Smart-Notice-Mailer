# Smart Notice AI

Smart Notice AI is an app that combines notice management, email delivery, file processing, AI summarization, and push notifications.

## Stack

- Frontend: React + Tailwind
- Backend: Node.js + Express
- AI Service: FastAPI + Hugging Face Transformers with a fallback summarizer
- Database: MongoDB
- Email: Nodemailer
- Push Notifications: Web Push
- File Support: PDF, DOCX, TXT

## Project Structure

```text
smart-notice-ai/
  client/       React + Tailwind frontend
  server/       Express API, MongoDB, email, push notifications
  ai-service/   FastAPI document extraction and summarization service
```

## Quick Start

### 1. Install JavaScript dependencies

```bash
npm install
npm run install:all
```

### 2. Install Python dependencies

```bash
cd ai-service
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
```

For Hugging Face Transformers mode, install the optional heavier dependencies:

```bash
pip install -r requirements-transformers.txt
```

### 3. Configure environment files

Copy the example files:

```bash
copy server\.env.example server\.env
copy client\.env.example client\.env
copy ai-service\.env.example ai-service\.env
```

For first run, MongoDB and SMTP are optional. The backend uses in-memory demo data if `MONGO_URI` is missing, and logs emails if SMTP is not configured.

To persist notice history across backend restarts, add MongoDB in `server/.env`:

```env
MONGO_URI=mongodb://127.0.0.1:27017/smart-notice-ai
```

If you use Docker, start MongoDB with:

```bash
docker run -d --name smart-notice-mongo -p 27017:27017 -v smart-notice-mongo-data:/data/db mongo:7
```

If the container already exists, start it again with:

```bash
docker start smart-notice-mongo
```

For MongoDB Atlas, use the Atlas connection string instead. When MongoDB is connected, the backend automatically seeds the admin account and demo departments into MongoDB, and notice history is saved permanently in the `notices` collection.

### 4. Run services

AI service:

```bash
cd ai-service
uvicorn app.main:app --reload --port 8000
```

Backend:

```bash
cd server
npm run dev
```

Frontend:

```bash
cd client
npm run dev
```

Open `http://localhost:5173`.

## Demo Login

When MongoDB is not configured, use:

- Email: `admin@smartnotice.ai`
- Password: `password123`

Demo data includes HR, Management, Development Team, QA Team, Design Team, and Finance departments. All static demo members use `zilagurgaon@gmail.com` as their recipient email so evaluator demos can show many departments while routing mail to one inbox. Outgoing messages use `Smart Notice AI <ashujoon097@gmail.com>` as the configured sender identity.

## Main Features

- Register/login with JWT
- Public registration sends an email OTP before account activation
- Department members can login after OTP verification
- Admin registration requests require approval from an existing admin
- Admin dashboard
- Team management
- Notice creation with PDF/DOCX/TXT uploads
- AI summary, key points, action items, deadlines, and priority
- Original notice + AI summary + attachments sent through email
- Browser push notification subscriptions
- Notice history and detail view

## Production Notes

- Add MongoDB Atlas through `MONGO_URI`
- Add SMTP credentials for real emails
- Add VAPID keys for push notifications
- Move uploads to Cloudinary or AWS S3 later
- Enable Hugging Face mode with `USE_TRANSFORMERS=true` after installing `requirements-transformers.txt`
