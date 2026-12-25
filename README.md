# Insights for PRTG

PRTG tells you what is down. This app tells you what it costs, which few causes are behind most alarms, which alarm emails you could probably avoid, and which disk fills up next.

**[Try the live demo](https://ttanlaka.github.io/insights/)** in your browser. All its data is made up.

![Home with sample data](docs/overview.png)

It needs Windows and a PRTG server. There is nothing to install, and it never changes anything in PRTG.

## Start

1. Download [Insights-for-PRTG.zip](https://github.com/ttanlaka/insights-for-prtg/releases/latest/download/Insights-for-PRTG.zip), unpack it and double-click **Start Dashboard.cmd**. The app opens in its own window. Windows may ask first, because the file comes from the internet.
2. Choose **Look at sample data** to try it, or enter your PRTG address and an API key with **read access**.

You can add more PRTG servers later with **PRTG servers** in the menu. All screens then show them together, or only the one you pick.

In PRTG you create the key under Setup, Account Settings, API Keys. **Put an icon on my desktop** makes the next start quicker.

## What you see

- **Home.** One widget for each question: what is down, are the services on target, how many emails could probably be avoided, which disk fills up next, and what to do first. Small trend lines and a comparison with the time before show if it gets better or worse. Below it, every device with its picture and its state. Click **Arrange widgets** to move or hide widgets.
- **Timeline.** Every failure of the period on one page, one row per device. Drag across it to zoom in, or play the period like a film. It also shows which devices keep failing together, when failures start and how long they last.
- **Network map.** Which device depends on which, worked out from what failed together. Correct it with a click. Pick a failure and watch how it spread, step by step.
- **Causes.** Hundreds of alarms become a short list of causes. When a router takes 25 sensors down, that is one cause. The app names the probable root and lists the reasons for and against it.
- **Alarm emails.** Every email is an envelope, and every fix has a switch. You see how many emails would be left if some devices depended on their router, if Ping spoke for the whole device, or if PRTG waited longer. All numbers are estimates. Each fix comes with its proof, a comparison of before and after, and the steps in PRTG.
- **Services.** Enter what an hour of downtime costs and which uptime you promised. You see the money lost and who missed the target.
- **Full disks.** Which disks reach their limit, in about how many days, and how sure that is.
- **Blind spots.** Times when PRTG saw nothing, forgotten devices, long pauses, and warnings that came hours before a failure.
- **Error log.** Every failure in plain words, with what to check. English and German messages are recognised. You can export it for Excel.
- **Report.** One report for your manager or customer, ready to print or save as PDF.

The strip at the top shows the whole year. Move or resize the window on it, and every screen follows. Ctrl+K finds any device, cause or service. There are light and dark colours.

![Network map with sample data](docs/map.png)

![Alarm emails with sample data](docs/emails.png)

![Services with sample data](docs/services.png)

## A full year of history

PRTG normally deletes failure records after 30 days. There are two ways to keep more:

- In PRTG, open Setup, System Administration, Core Server, Historic Data Purging and set the log file records to 365 days.
- Open this app at least once a month. It saves the records it reads in the `data` folder, one file for each server.

Records that PRTG has already deleted do not come back.

## Your data

- The app runs only on your PC, and other computers cannot open it.
- If you choose to remember the key, it is encrypted for your Windows account.
- A saved copy contains your device names but not your key.

## How it counts

- A **service** is a PRTG group. It is interrupted while at least one of its devices is down. You can leave devices out.
- A **device** is down when its Ping is down. Without Ping, all its sensors must be down.
- A crossed limit, such as a full disk, is an alarm but not an interruption.
- Failures that start within two minutes of each other count as one event. With several PRTG servers, an event never spans two of them.
- With several servers, each one only counts from its own first record. If one cannot be reached, its time since then counts as not seen, not as uptime.
- Devices that have been down for more than a week without a break are left out of the service numbers and listed under Blind spots.
- When PRTG watched a service for less than 90 % of the time, the app shows **Unknown** instead of a result.
- The app cannot see your notification settings, so it counts one **email** for every time a sensor was down longer than the waiting time you choose. An email counts as avoidable only if the device it would depend on was down at the same moment and sent its own email.
- The cost is the interrupted time multiplied by the hourly cost you enter. It is an estimate.

## Limits

- Early version, tested with sample data, a simulated PRTG server and the log of one small real PRTG server. Dependencies between devices have only been tested with sample data. Try a suggestion on one device first.
- PRTG does not tell the app which cables exist. The network map is a suggestion until you confirm it.
- The device pictures are guessed from the device names.
- The forecast continues the trend of the last 60 days. It cannot know about a sudden change.
- It uses the PRTG API v1.

## Change the app

The source is in `app` and needs Node.js. Run `npm install`, then `npm run build`, which also updates `dashboard.html`. `npm test` runs the tests.

## License

MIT. This project is not affiliated with Paessler. PRTG is a trademark of Paessler GmbH.
