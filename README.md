# Supplier Management Node Plain

Plain Node.js supplier management dashboard with MongoDB and Excel import/export.

## Requirements

- Node.js 18 or newer
- npm
- A MongoDB database connection string

## Setup

1. Install dependencies:

   ```powershell
   npm install
   ```

2. Create a local environment file from the example:

   ```powershell
   Copy-Item .env.example .env
   ```

3. Edit `.env` and set your MongoDB values:

   ```env
   MONGODB_URI=mongodb+srv://<username>:<password>@<cluster>/<database>?retryWrites=true&w=majority&appName=Cluster0
   DB_NAME=supplier_electronics
   PORT=3000
   ```

4. Start the app:

   ```powershell
   npm start
   ```

5. Open:

   ```text
   http://localhost:3000
   ```

## Notes

- `.env` is intentionally ignored by git because it contains local secrets.
- `node_modules` is intentionally ignored by git. Run `npm install` after cloning.
- `package-lock.json` is committed so installs are reproducible.

