# Firm HRMS (50 employees)
## Run the server (on an office PC or cloud VM)
    npm install
    OFFICE_LAT=28.6139 OFFICE_LNG=77.2090 OFFICE_RADIUS=200 JWT_SECRET=<long-random> npm run server
First start prints the admin login. Change/create staff in the Employees panel.
## Field attendance
Staff open https://<your-domain> on their phone. GPS needs HTTPS: put the server behind Caddy or nginx with a TLS cert.
## Desktop app
    HRMS_URL=https://<your-domain> npm run desktop      # run
    npm run dist                                         # build installer (.exe/.dmg/AppImage)
## Back up
Copy hrms.db AND the photos/ folder daily. Leave quotas: LV_CASUAL, LV_SICK, LV_EARNED. Professional tax: PT.
