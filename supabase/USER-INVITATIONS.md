# Portal user invitations

The administrator's **Users and Roles** panel sends invitations through the
`admin-users` Supabase Edge Function.

## One-time deployment setup

To avoid manually deploying the function from Supabase after every code change,
GitHub Actions deploys it automatically whenever changes to
`supabase/functions/admin-users/**` reach `main`.

1. Create a Supabase personal access token from your Supabase account.
2. In GitHub, open **Settings → Secrets and variables → Actions**.
3. Add a repository secret named `SUPABASE_ACCESS_TOKEN` and paste the token.
4. Merge the portal invitation PR. The deployment workflow will publish the updated function.

The project reference is already configured in the workflow. The function uses
Supabase's server-side environment variables, including `SUPABASE_SERVICE_ROLE_KEY`.
That key is never placed in the website or repository.

## Invitation behavior

- The administrator enters only the invitee's email address.
- Supabase sends the standard **Invite user** email.
- The invitee follows the link and sets their own password.
- Every new account starts with the `learner` role.
- The display name is initialized from the email prefix and can be updated later.
- Existing administrators can change roles from the portal's user directory.

## Redirect URL

The following URL must be included in Supabase Authentication's allowed redirect URLs:

```
https://irmosaka.github.io/AV-Marketing-Academy/
```

Keep the Supabase **Invite user** email template's confirmation URL intact
(typically `{{ .ConfirmationURL }}`).
