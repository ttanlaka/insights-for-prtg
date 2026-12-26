# Insights for PRTG

[![Latest release](https://img.shields.io/github/v/release/ttanlaka/insights-for-prtg)](https://github.com/ttanlaka/insights-for-prtg/releases/latest) [![MIT License](https://img.shields.io/github/license/ttanlaka/insights-for-prtg)](LICENSE)

PRTG tells you what is down. This app tells you what it costs, which few causes are behind most alarms, which alarm emails you could probably avoid, and which disk fills up next.

**[Try the live demo](https://ttanlaka.github.io/insights/)** · **[Download for Windows](https://github.com/ttanlaka/insights-for-prtg/releases/latest/download/Insights-for-PRTG.zip)** · [Install](#install) · [How it works](#how-it-works) · [Limits](#limits) · [License](#license)

![The home page: causes, servers, services, alarm emails and the next full disk](docs/overview.png)

It runs on your own PC, only reads from PRTG and needs no installation. All pictures here show made-up sample data.

## See it in action

### See your network live

PRTG at the top, one island for each group, one picture for each device. When a device fails, its cable turns red. Click it to see its errors.

![Signals travel from PRTG to the devices, and an alarm travels back](docs/live.gif)

### See what a device measured before it failed

Ping, CPU, memory, traffic and disk space of one device, on one time axis, with its failures marked in every graph. Here the CPU was close to its limit for five hours before PRTG reported an error. Click a failure and choose **See what it measured before**, or drag across a graph to zoom in.

![Graphs of one device: the CPU load rises hours before the alarm](docs/graphs.png)

### Watch how a failure spread

The network map shows which device probably depends on which, worked out from what failed together. Pick a failure and replay it step by step. The app names the probable root cause and lists the reasons for and against it.

![A failure in the data centre spreads over the network map and recovers](docs/replay.gif)

### See which alarm emails you could avoid

Every email is an envelope, and every fix has a switch. Each fix comes with its proof and the steps in PRTG. All numbers are estimates.

![Switching fixes off and on changes the number of alarm emails](docs/emails.gif)

### Keep several PRTG servers in one view

See all sites together or pick one. If a server cannot be reached, the others keep working.

![Switching from all servers to the branch offices and back](docs/servers.gif)

## All screens

| Screen | The question it answers |
| --- | --- |
| **Home** | What is down, what does it cost, and what should I do first? You can move and hide the widgets. |
| **Graphs** | What did this device measure, what is usual at this hour, and what changed before the failure? |
| **Timeline** | When did what fail, and which devices keep failing together? |
| **Network map** | What depends on what, and how did a failure spread? |
| **Causes** | Which few causes are behind hundreds of alarms? |
| **Error log** | What does this error mean, and what should I check? Understands English and German messages and exports to Excel. |
| **Alarm emails** | Which emails could we probably avoid, and how? |
| **Full disks** | Which disk reaches its limit, and in about how many days? |
| **Blind spots** | When did PRTG see nothing, and what has been forgotten? |
| **Services** | Did we keep the uptime we promised, and what did downtime cost? |
| **Report** | One report for a manager or customer, ready to print or save as PDF. |

| Services | Causes |
| --- | --- |
| ![Uptime, targets and cost for each service](docs/services.png) | ![Causes sorted by lost service time](docs/causes.png) |
| **Timeline** | **Full disks** |
| ![Every failure of the year, one row for each device](docs/timeline.png) | ![Free space of each disk with a forecast](docs/disks.png) |

The strip at the top shows the whole year. Move or resize the window on it, and every screen follows. Ctrl+K finds any device, cause or service. There are light and dark colours.

## Install

**You need** Windows 10 or 11, a PRTG server that this PC can reach, and a PRTG API key with **read access**.

1. Download [Insights-for-PRTG.zip](https://github.com/ttanlaka/insights-for-prtg/releases/latest/download/Insights-for-PRTG.zip) and unpack it into a folder where it can stay.
2. Double-click **Start Dashboard.cmd**. The app opens in its own window. Windows may ask first, because the file comes from the internet.
3. In PRTG, create the key under Setup, Account Settings, API Keys.
4. Enter your PRTG address and the key. To look around first, choose **Look at sample data**.

**Put an icon on my desktop** on the start page makes the next start quicker. You can add more servers later with **PRTG servers** in the menu.

**Update:** close the app, then copy the new files over the old ones. Keep the `data` folder, and your keys, history and settings stay.

**Remove:** delete the folder and the desktop icon. Nothing else was installed.

### Keep a full year of history

PRTG normally deletes failure records after 30 days. There are two ways to keep more:

- In PRTG, open Setup, System Administration, Core Server, Historic Data Purging and set the log file records to 365 days.
- Open this app at least once a month. It saves the records it reads in the `data` folder, one file for each server.

Records that PRTG has already deleted do not come back.

## How it works

```mermaid
flowchart TB
  subgraph pc["Your PC"]
    page["<b>App page</b><br/>dashboard.html<br/>all calculations and screens"]
    helper["<b>Local helper</b><br/>Start-Dashboard.ps1<br/>only this PC can reach it"]
    data[("<b>data folder</b><br/>encrypted keys<br/>history and settings")]
  end
  p1["PRTG server 1"]
  p2["PRTG server 2"]
  page <-->|"localhost, with a secret<br/>that is new at every start"| helper
  helper <--> data
  helper -->|"PRTG API, read only"| p1
  helper -->|"PRTG API, read only"| p2
```

- **Local helper.** A small web server in PowerShell, which is part of Windows. It passes the page's questions on to PRTG and adds the key.
- **App page.** One file with everything in it, built with React, TypeScript and Tailwind CSS. It loads nothing from the internet.
- **Graphs.** Drawn with uPlot, the engine Grafana uses. PRTG answers about five questions about measurements a minute, so the graphs of a device with many sensors arrive one after the other.
- **While it is open,** the app reads new records every minute. After you close the window, the helper stops by itself within about ten minutes, or at once with **Close app**.

### Your data

- Nothing is sent to anyone except your own PRTG servers. There is no tracking and no account.
- If you choose to remember a key, it is encrypted for your Windows account. Each key only goes to its own server. Use an `https` address, so the key is also protected on the network.
- The history in the `data` folder is not encrypted. It contains device names and error messages.
- **Save a copy** makes a file with your device names in it, but never your key.

<details>
<summary><b>How it counts</b></summary>

- A **service** is a PRTG group. It is interrupted while at least one of its devices is down. You can leave devices out.
- A **device** is down when its Ping is down. Without Ping, all its sensors must be down.
- A crossed limit, such as a full disk, is an alarm but not an interruption.
- Failures that start within two minutes of each other count as one event. With several PRTG servers, an event never spans two of them.
- With several servers, each one only counts from its own first record. If one cannot be reached, its time since then counts as not seen, not as uptime.
- Devices that have been down for more than a week without a break are left out of the service numbers and listed under Blind spots.
- When PRTG watched a service for less than 90 % of the time, the app shows **Unknown** instead of a result.
- The app cannot see your notification settings, so it counts one **email** for every time a sensor was down longer than the waiting time you choose. An email counts as avoidable only if the device it would depend on was down at the same moment and sent its own email.
- The cost is the interrupted time multiplied by the hourly cost you enter. It is an estimate.

</details>

## Limits

- This is an early version. It has been tested with sample data and simulated PRTG servers, and an earlier version with the log of one small real PRTG server. Dependencies between devices have only been tested with sample data, so try a suggestion on one device first.
- PRTG does not tell the app which cables exist. The network map is a suggestion until you confirm it.
- The device pictures are guessed from the device names.
- The forecast continues the trend of the last 60 days. It cannot know about a sudden change.
- With several servers, all share one currency and one waiting time for emails.
- The graphs of measurements have only been tested with simulated PRTG servers. Some sensors may show a number without its unit.
- Measurements are not part of a saved copy.
- It uses the PRTG API v1.

Found a problem or have an idea? [Open an issue](https://github.com/ttanlaka/insights-for-prtg/issues). Please leave out keys, addresses and real device names.

## Build it yourself

You need Node.js 24 or newer.

```powershell
git clone https://github.com/ttanlaka/insights-for-prtg.git
cd insights-for-prtg/app
npm install
npm test
npm run build
```

The build writes `dashboard.html` and `THIRD-PARTY-NOTICES.txt` in the main folder. To try the app without a real PRTG, run `node test/fake-prtg.ts` and connect to `http://127.0.0.1:8793` with the key `good+key/1=`.

| Where | What |
| --- | --- |
| `Start-Dashboard.ps1` | The local helper |
| `app/src/analysis.ts` | Failures, services, causes and forecasts |
| `app/src/noise.ts` | Alarm emails and fixes |
| `app/src/values.ts` | Reading measurements |
| `app/src/plot.tsx` | The graphs |
| `app/src/live.tsx` | The live network on the home page |
| `app/art` | The 3D device pictures, made with Blender |
| `app/src/network.ts` | Dependencies and probable root causes |
| `app/src/sites.ts` | Several servers in one view |
| `app/test` | Tests and the simulated PRTG |

## License

[MIT](LICENSE). You may use, change and share this app for free, also at work and in commercial products. Keep the copyright and license text in copies. It comes without a warranty.

The app contains other open source packages, such as React, Motion, D3, uPlot, Lucide icons and the Archivo font. Their licenses are in [THIRD-PARTY-NOTICES.txt](THIRD-PARTY-NOTICES.txt).

This project is not affiliated with Paessler. PRTG is a trademark of Paessler GmbH.
