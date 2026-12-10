# interest, the free experimental editor for OpenStreetMap

## What even is it?

- interest is a JavaScript OpenStreetMap editor (see <https://osm.org>) for simple and heavy mapping tasks.
- It is powerful and very lightweight for what it does.
- It can be ran on an iPhone 6s, and any older device easily without too much trouble. It is supported broadly across Chrome, Firefox, Safari, Opera, and Edge. It has been tested on many older devices and runs well!
- Simple as iD to use, complex as JOSM if needed (and fast!).
- Includes unique and useful advanced features such as line and area autocomplete, and datum/coordinate reference system (CRS) switching!
- Even though it is experimental, it is decently pretty stable for how new it is. I won't oversell though.

## AI Disclosure

This project is not vibe-coded.

We use AI for help with debugging complex problems, not to code this entire project.

We still believe in humans.

## Licenses

This entire project is licensed under the GNU General Public License, version 3. Some CSS is from CC0-1.0 <https://creativecommons.org/publicdomain/zero/1.0/legalcode>, used from sites like <https://lore.kernel.org>. (see <https://lore.kernel.org/all/216dark.css?6acd7480>)

## Error reporting

interest sends error reports to [Rollbar](https://rollbar.com) so bugs can be found and fixed. It is on by default, and you are asked about it on first use. I am not evil.

What is sent: the error message and stack trace, your browser and screen size, the interest version, and the page url WITHOUT the map position (the part after #).

What is not sent: your ip address, your osm login or username, or session recordings. Nothing is collected beyond errors.

The rollbar SDK is self-hosted at `public/js/vendor/rollbar.min.js`. Token is on the actual site's secrets.
