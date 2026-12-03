# Vashisth Academy — Full-Stack Learning Management System (LMS)

**Learn. Practice. Achieve.**

A full-stack EdTech Learning Management System for **Vashisth Academy** supporting Classes **1 to 12**, dedicated subject dashboards, video lectures with progress tracking, assignments with file/code/text submissions, auto-graded quizzes, live & past contests, mock interviews, configurable weighted scorecards, XP leaderboards, real-time Socket.IO notifications, and a protected Administrator Console (`/admin`).

## Architecture & Stack
- **Frontend (`client/`)**: React 19, Vite 6, React Router v7, Tailwind CSS v4, Framer Motion, Lucide React, Recharts, Axios, Socket.IO Client
- **Backend (`server/`)**: Node.js, Express, Mongoose ODM, JWT (`httpOnly` cookies + CSRF protection), Google OAuth (`google-auth-library`), `bcrypt`, Multer, Cloudinary (with local upload fallback), Nodemailer (with dev console fallback), Socket.IO
- **Database**: MongoDB (connects to `MONGODB_URI` when provided, or automatically starts a persistent local WiredTiger MongoDB instance in `server/.db-data` for zero-config local execution)

## Quick Start

1. **Install dependencies** (already installed if built locally):
   ```bash
   npm install
   npm install --prefix server
   npm install --prefix client
   ```

2. **Environment configuration**:
   - Configure `server/.env` (see `server/.env.example`)
   - Configure `client/.env` (see `client/.env.example`)

3. **Seed database & run development servers**:
   ```bash
   npm run seed
   npm run dev
   ```
   - Frontend: `http://localhost:5173`
   - Backend API: `http://localhost:5000`

## Demo Student Account
- **Email**: `aarav.sharma@vashisth.edu`
- **Password**: `Student@123`

## Administrator Access
- Provisioned securely on the backend using `ADMIN_EMAIL` and `ADMIN_INITIAL_PASSWORD` from `server/.env`.
- Requires changing the initial password immediately upon first login.
- `/admin` and `/api/admin/*` strictly enforce role and email authorization on the server.
# VASHISTH-ACADEMY-Portal
