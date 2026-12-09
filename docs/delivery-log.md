# Delivery Log

This log is the durable record of completed and in-review work. Jira boards are work-in-progress
views and hide `Done` items by default, so the board alone is not an archive. Every task with a
reviewed pull request gets a row here, and every such ticket gets the `artifact` label in Jira.

## Current work

| Ticket | Scope | Pull request | Commit | State | Evidence |
|---|---|---|---|---|---|
| SCRUM-20 | BE-04 event mode, event CRUD, 90 percent early warning and cooldown | [#4](https://github.com/attharfirdaus/markisha/pull/4) | `65191ca` | Merged | 36 API tests, contract lint/validate/check, detector tests |
| SCRUM-21 | BE-05 occupancy history, baseline prediction, analytics and reports | [#4](https://github.com/attharfirdaus/markisha/pull/4) | `65191ca` | Merged | Same suite as SCRUM-20 |
| SCRUM-22 | FE-PUB-04 public event calendar and alternative ordering | [#5](https://github.com/attharfirdaus/markisha/pull/5) | `87fa93a` | In review | Web tests and production build, manual public event flow |
| SCRUM-23 | FE-PUB-02b public prediction integration | [#5](https://github.com/attharfirdaus/markisha/pull/5) | `87fa93a` | In review | Web tests and production build, manual prediction flow |
| SCRUM-24 | FE-ADM-03 analytics dashboard and violation recap | [#5](https://github.com/attharfirdaus/markisha/pull/5) | `87fa93a` | In review | Web build, API incident and analytics endpoints, manual incidents page |
| SCRUM-25 | FE-ADM-04 event management and event report | [#5](https://github.com/attharfirdaus/markisha/pull/5) | `87fa93a` | In review | Web build, event rename through the dashboard saved to the API, public page reflected it |

`87fa93a` is the integration commit on `feat/integration-event-mode-prediction`. It includes the
merge of `atthar-branch` and the API wiring. The PR head will move if review changes are added.

## Earlier deliveries

| Pull request | Scope | State |
|---|---|---|
| [#1](https://github.com/attharfirdaus/markisha/pull/1) | Core parking API, status rules, Telegram notifications | Merged |
| [#2](https://github.com/attharfirdaus/markisha/pull/2) | Public web, kiosk display, admin lot and calibration baseline | Merged |
| [#3](https://github.com/attharfirdaus/markisha/pull/3) | Admin auth, config and threshold endpoints | Merged |

## Jira archive view

Jira boards show the current sprint, not the full history. Use these JQL queries and save one as a
filter so the completed work stays visible.

```text
project = SCRUM AND statusCategory = Done ORDER BY resolved DESC
project = SCRUM AND labels = artifact ORDER BY key ASC
```

Label convention:

- `artifact` marks a ticket whose PR and verification are recorded here.
- `pr-4` and `pr-5` link a ticket to its current pull request.

## When to add a row

1. Open the pull request.
2. Add the ticket, scope, PR, commit and the checks that passed.
3. Add the `artifact` label to the Jira ticket.
4. Update the row when the PR merges, and add any review commit to the evidence column.
