**Title:** `Docs: Run an Experiment doesn't warn about wiring mistakes that silently break results`

### Is your feature request related to a problem?

Apps that follow "Run an Experiment" can look fine and still measure nothing. I gave Flagsmith's "Set up an experiment
with a coding agent" prompt, pointing at this page, to coding agents and ran what they built against a self-hosted
Flagsmith. With `gpt-5.4-mini`, 0 of 64 Node.js apps were wired correctly. 25 crashed or returned errors; the other 39
looked fine but measured nothing useful: 17 used the IP address as the identity, 11 a fixed identifier, 3 a new identity
per request, and 8 had other mistakes (5 recorded no exposures). On every model I tried, most of the apps also stopped serving when Flagsmith was unreachable.

### Describe the solution you'd like.

A short wiring checklist on the page, before "Instrument your application": one stable identifier per visitor, get the
experiment flag for it where the variation is shown, track conversions with the same identifier, one client created at
startup with events enabled, close or flush on shutdown, and a timeout plus a default value. Plus a timeout and a
default flag handler in the "Initialise" examples. In my test the checklist took wiring to 33 of 50, and apps still
serving with Flagsmith down from 9 of 64 to 42 of 50.

### Describe alternatives you've considered

A longer self-hosted note about the events URL (some agents passed it under option names the Node.js SDK doesn't read).
I tested that too, but it didn't clear the bar I set before running, so I left it out.

### Additional context

I'll open a PR with the change. Method, every run and the results: https://github.com/vidit-16/silent-split
