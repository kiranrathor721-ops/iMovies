# iMovies — Online Cinema Ticket Booking Platform

A full-stack MERN (MongoDB, Express.js, React.js, Node.js) cinema ticket reservation platform designed for movie-goers and multiplexes in **Ujjain, Madhya Pradesh** (Cosmos Multiplex Cinema, Treasure Bazaar Cinemas, and Rajshree Picture Palace).

## Features
- **Movie Discovery:** Featured film showcase, search by title/director/cast, and Genre & Language filters.
- **Ujjain Showtimes & Live Seats:** Date-wise showtimes with an interactive 8×10 auditorium grid (Standard & VIP rows) and real-time WebSocket seat locking.
- **Payment Gateway:** Order creation, transparent INR (`₹`) breakdown, UPI / Credit & Debit Card / Net Banking checkout, and HMAC-SHA256 verification.
- **Booking & Account Management:** JWT authentication, e-ticket codes (`IMV-XXXXXX`), ticket cancellation/rescheduling, Watchlist, and Audience Reviews.
- **Admin Operations Console:** First-run claimable admin setup, Movie/Theater/Showtime CRUD, Box Office metrics, and review moderation.

## Tech Stack
- **Frontend (`Client/`):** React, Vite, Bootstrap 5, React-Bootstrap, React Router, Axios, React Icons
- **Backend (`server/`):** Node.js, Express.js, Mongoose, WebSocket (`ws`), CORS, Body-Parser, JWT, bcryptjs
- **Database:** MongoDB (`mongodb://127.0.0.1:27017/Imovies`)

## Running Locally
1. Start MongoDB locally on port `27017`.
2. **Backend:**
   - `cd server`
   - `npm install`
   - Copy `.env.example` to `.env` (`PORT=8000`, `MONGO_URI=mongodb://127.0.0.1:27017/Imovies`, `CLIENT_URL=http://localhost:5173`)
   - `npm start`
3. **Frontend:**
   - `cd Client`
   - `npm install`
   - `npm run dev`
4. Open `http://localhost:5173` in your browser.
