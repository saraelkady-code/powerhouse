# Powerhouse

A local, dependency-free Bluetooth Low Energy workspace built with HTML, CSS, vanilla JavaScript, and Python's standard library. No account, telemetry, cloud service, or external assets are used.

## Run on a desktop

Install Python 3 if it is not already available. On Windows, double-click **Start Powerhouse.bat**. Alternatively, run `python serve.py` (or `py -3 serve.py`) in this folder. The launcher binds to `127.0.0.1` and opens `http://localhost:8765/`. Keep the terminal open; press Ctrl+C to stop it. Use `python serve.py --port 0` to choose an available port, or `--no-browser` to avoid opening a tab.

Use a current Chromium-based browser with Web Bluetooth enabled, such as Chrome or Edge, where the OS/browser combination supports it. Bluetooth access requires a secure context; `localhost` qualifies. Browser support and individual Bluetooth features vary. Bluetooth itself and browser/OS permissions must be enabled.

## Use on mobile

The interface is responsive. To use it on a phone, independently host these static files on an HTTPS origin you control or use an appropriate secure local development setup; the desktop server intentionally listens only on that computer's loopback interface. Never expose the included development server to the network. The browser may offer installation as a PWA and can cache the app for offline use after a successful visit, depending on platform and browser. iOS browsers do not currently expose Web Bluetooth; Android browser support varies. Installing the app does not grant Bluetooth capabilities that the browser lacks. No Python is needed on the phone.

## Bluetooth and privacy

- Choose **Discover devices** to open the browser's own permission chooser. It controls discovery; the application cannot perform an unrestricted continuous scan or stop the chooser. Only the device you select is made available.
- The list is not the OS pairing list. Previously authorized browser devices can be restored only when `Bluetooth.getDevices()` is supported; an authorized device is not necessarily nearby or connected. “Connected” means a GATT connection established by this app, not all operating-system connections. Classic Bluetooth devices and device categories are not generally exposed.
- Battery, Device Information, and Audio Stream Control services are requested at selection. Enter additional 16-bit or full 128-bit service UUIDs on the Discover page **before** choosing the device. Web Bluetooth exposes only authorized services, and some devices require pairing or reject reads. Re-select a device with additional UUIDs to request more access.
- My Devices has Battery, Input, Sound, and Other tabs. Battery includes every authorized device, including those without a battery reading. After connecting, an exposed Human Interface Device service suggests Input and an exposed Audio Stream Control service suggests Sound. Browsers may block or not expose these services, and a device exposing both remains unclassified. Other devices includes unclassified devices and asks you to choose a category; you can change or override automatic classification. Manual categories are stored locally by browser device identifier and removed when you forget the device through Powerhouse.
- The inspector lists available services, characteristics, and their read, write, notify, and indicate properties. It can read and subscribe when permitted; it does not write characteristic values. Battery levels are read only when a compatible Battery Service is exposed. Device removal revokes browser permission only when `BluetoothDevice.forget()` is available; it may not unpair the OS device.
- Signal monitoring is offered only when the experimental `watchAdvertisements` API exists and the user enables it. The browser may reject it, and advertisements may not contain RSSI. It stops when the page is hidden. RSSI is not a distance measurement.
- Activity and appearance preferences are stored locally in browser storage, separately per origin and browser profile. Activity is capped at 200 events and can be cleared. Device handles, connection state, and signal history are kept in memory. Appearance can be exported or imported as JSON. Browser storage policies or private browsing may erase data.
- The Python server serves local static files only; it does not access the Bluetooth adapter, enumerate paired devices, or send device data anywhere. The app does not make external requests. Permissions are requested only after a user action.

## Troubleshooting

If Bluetooth is unavailable, check browser support, secure-context status, Bluetooth power, OS permissions, and whether another application is using the device. A browser can report adapter availability without exposing an on/off control. Some devices cannot be used with Web Bluetooth even when they appear in OS settings. If the default port is occupied, choose a different one with `--port`.

Run the local server checks with `python -B -m unittest test_server`.
