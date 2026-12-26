# Offline provider balance report (W115, development only)

The default part of draft #746 is available as a one-shot command:

```sh
node scripts/read-provider-credits.mjs --provider openalex
node scripts/read-provider-credits.mjs --provider venice
```

Each prints one JSON line: status unknown, observedAt null and values null. The
checkedAt timestamp dates the offline report, not an observation; the source
names the public interface, not a contacted endpoint. Exit 0 means the offline
command ran, never that a balance was read or that it is zero. No environment
credential is read, no connection is made, no account is identified or bound,
and no monitor, scheduler, purchase, runtime or UI is changed. The command
rejects --read; the module rejects Boolean read: true. There is no live request
implementation. Other providers remain outside this two-provider report.

The owner must separately authorize any live reading, including the account
binding and cost. The offline report is not evidence of either. Hosted tests
exercise the module and real CLI (including symlink entry points), with no
provider calls. The existing credit monitor and offline ledger are not joined
or changed here.
