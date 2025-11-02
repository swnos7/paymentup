# Out of Service!

This project is a tongue-in-cheek browser driving adventure tailored for delinquent clients. Players roam a neon open-world city, tail a runaway customer, collect signed invoices, and keep the retainer meter alive. The only way to guarantee reactivation? Smash the “Contact Billing” button and settle up.

## Gameplay Snapshot

- **Controls:** `WASD` or arrow keys steer the support cruiser; hold `Shift` for nitro (consumes retainer).
- **Objective:** Free-roam the grid, keep pressure on the fleeing client, collect invoice dossiers, dodge roadblocks and drones.
- **Structure:** Persistent open-world chase with minimap, progress bar, particle effects, and a payment CTA on failure.
- **Call to action:** When the retainer meter empties, the game reminds players that payment is the real unlock.

## Stack

- Plain HTML/CSS/JavaScript (no build tooling needed).
- Works entirely client-side; deploy by copying the project contents to your hosting space.

## Running Locally

Open `index.html` in a browser. No dependencies are required.

## Customization

- Update the billing contact link in `index.html` (search for `mailto:`) to point at your finance inbox.
- Reskin colors and UI accents in `style.css`, starting with the `:root` palette and `.panel`, `.hud`, `.overlay` sections.
- Tune difficulty or pacing in `game.js`: tweak `WORLD`, `ROAD`, hazard spawn timers, retainer drain, or the `PROGRESS_TARGET`.
- Swap `favicon.svg` for your brand mark if you want the domain to match your identity.

## Deploying

Upload all files to your web host or configure your domain to serve the contents of this folder. The project is self-contained.

Once deployed, visit the page, play a round, and confirm the support CTA opens the right inbox before sharing the link with your client.
