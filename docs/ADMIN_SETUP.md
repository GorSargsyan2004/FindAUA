# FindAUA one-administrator setup

FindAUA supports exactly **one** administrator. Students cannot grant admin privileges to others. All administrative operations are checked server-side and logged. Admin actions include report review; browsing/removing any Campus Moment photo, event discussion message or photo comment; removing events; restricting event creation or content posting; warning users; deleting individual biased ratings; resetting ratings; and deleting accounts. All are protected by backend authorization, not merely hidden buttons.

After starting the real app, run this from the VPS (interactive TTY required):

```bash
sudo docker compose exec -it findaua node create-admin.mjs yourname@edu.aua.am
```

Choose a strong, unique 12+ character password. The command prints an **authenticator secret once**. Immediately enroll a manual TOTP account in Microsoft Authenticator, Google Authenticator, 1Password or similar: issuer **FindAUA**, 6 digits, 30-second interval. Do **not** place the secret in the website or share it with students. Sign in using the same ordinary login form as students. After your email and password are accepted, a separate second step asks for the 6-digit authenticator code. There is no visible administrator login option to regular visitors.

This command replaces any existing administrator and revokes that account's previous sessions. Keep a secure recovery plan for your password and authenticator secret. Re-running the command reconfigures the admin and rotates TOTP.

Check configuration:

```bash
sudo docker compose exec -T findaua node preflight.mjs
```

No permanent admin password, authenticator secret or test database is in the release ZIP. Keep database access, SSH keys and backups private. Admin accounts have shorter session lifetime than student accounts. Do not run admin setup in a public web terminal.
