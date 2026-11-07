# Ken Cook Soulfood — Website

A single-file, mobile-first restaurant website (`index.html`). There's no build step, so it can be hosted anywhere (Netlify, GitHub Pages, any web host).

## What it does to keep visitors on the page
- **Sticky header** with a live "Open / Closed · opens tomorrow" status worked out from the hours.
- **Sticky phone action bar** with Call, Order and Directions buttons always one tap away.
- **Today's Special** banner that changes automatically by day of the week.
- **Tabbed menu** whose tabs stay pinned at the top while you scroll the menu.
- **Build Your Plate** picker (meat + 2 sides + bread) with a running total.
- **Order cart**: a floating button and a slide-out drawer. The visitor's browser remembers the cart. "Text Order to Ken" opens the phone's texting app with the full order already typed out.
- **Catering request form**: opens the visitor's email app with the request filled in.
- Reviews, hours table (today highlighted), Google Map, FAQ and a Facebook link.

## Before handing it to the owner (everything is in the `SITE` object at the top of the `<script>`)
Every line marked `TODO` is a placeholder:
- phone, text-order number, email, address
- hours and daily specials
- **menu prices** (all placeholders)
- reviews (swap in real quotes, with the customer's permission)
- photos: set `heroImg`, `aboutImg`, and any dish's `img` to an image path, e.g. `images/oxtails.jpg`

## Deploy
Drag the `ken-cook-soulfood` folder onto https://app.netlify.com/drop, or upload `index.html` to any host.
