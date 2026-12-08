import { readFileSync } from "node:fs";
import { expect, it } from "vitest";

const unit = (extension: string) => readFileSync(new URL(
  `../deploy/systemd/askrigor-research-record-export.${extension}`, import.meta.url,
), "utf8").split(/\r?\n/u);

it("schedules the root-only archive once per UTC day and catches up after downtime", () => {
  const timer = unit("timer");
  expect(timer.filter((line) => line.startsWith("OnCalendar="))).toEqual(["OnCalendar=*-*-* 02:15:00 UTC"]);
  expect(timer).toEqual(expect.arrayContaining([
    "Persistent=true", "Unit=askrigor-research-record-export.service", "WantedBy=timers.target",
  ]));
  expect(unit("service")).toEqual(expect.arrayContaining([
    "Type=oneshot", "User=root", "Group=root", "UMask=0077", "StateDirectory=askrigor-research-record-exports",
    "StateDirectoryMode=0700", "ExecStart=/opt/askrigor/living-evidence/export-research-record.sh",
  ]));
});
