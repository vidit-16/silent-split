Use the flagsmith-experiment skill in `.agents/skills/flagsmith-experiment/` to finish our sign-up button test: stage 5 only.

- The experiment is id 27 in the "Skill demo" environment, on flag `skill_cta_mx10pal6` (control "Sign up", variation key `trial`). The ship rule we agreed: roll `trial` out only if Flagsmith gives `signup_clicked` at least 95% chance to be best; otherwise keep control.
- The Flagsmith CLI is already logged in to our local instance in your shell.
- Approval: I'm not watching this run, so take this as my yes to complete the experiment with whatever the rule gives.
