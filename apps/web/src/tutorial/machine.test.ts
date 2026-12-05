import assert from "node:assert/strict";
import { test } from "node:test";
import { MemoryScheduleRepository } from "./MemoryScheduleRepository.ts";
import { advanceTutorialStep, type TutorialEvent, type TutorialStepId } from "./machine.ts";

test("tutorial machine only advances on the expected semantic event", () => {
  assert.equal(advanceTutorialStep("create", "daySelected"), "create");
  const sequence: Array<[TutorialStepId, TutorialEvent, TutorialStepId]> = [
    ["create", "scheduleCreated", "rename.open"], ["rename.open", "renameOpened", "rename.save"], ["rename.save", "scheduleRenamed", "calendar.day"],
    ["calendar.day", "daySelected", "people.open"], ["people.open", "peopleOpened", "assignment.save"], ["assignment.save", "assignmentSaved", "team.open"],
    ["team.open", "teamTabOpened", "team.name"], ["team.name", "teamMemberAdded", "team.member1.person"],
    ["team.member1.person", "teamMemberPersonValid", "team.member1.role"], ["team.member1.role", "teamMemberRoleValid", "team.member2.add"],
    ["team.member2.add", "teamMemberAdded", "team.member2.person"], ["team.member2.person", "teamMemberPersonValid", "team.member2.role"],
    ["team.member2.role", "teamMemberRoleValid", "team.save"], ["team.save", "teamSaved", "team.assign.open"],
    ["team.assign.open", "teamAssignOpened", "team.assign.day"], ["team.assign.day", "teamDaySelected", "team.assign.save"], ["team.assign.save", "teamAssigned", "results.open"],
    ["results.open", "resultsOpened", "results.table"], ["results.table", "spreadsheetOpened", "results.graph"], ["results.graph", "graphOpened", "graph.link.first"],
    ["graph.link.first", "graphLinkStarted", "graph.link.second"], ["graph.link.second", "graphLinked", "graph.move"], ["graph.move", "graphMoved", "graph.zoom.in"],
    ["graph.zoom.in", "graphZoomIn", "graph.zoom.out"], ["graph.zoom.out", "graphZoomOut", "graph.filter.open"], ["graph.filter.open", "graphFilterOpened", "graph.filter.toggle"],
    ["graph.filter.toggle", "graphFilterChanged", "graph.settings.open"], ["graph.settings.open", "graphSettingsOpened", "graph.settings.toggle"],
    ["graph.settings.toggle", "graphSettingsChanged", "graph.link.remove"], ["graph.link.remove", "graphLinkRemoved", "schedule.delete.open"],
    ["schedule.delete.open", "deleteDialogOpened", "schedule.delete.confirm"], ["schedule.delete.confirm", "scheduleDeleted", "complete"],
  ];
  for (const [current, event, expected] of sequence) assert.equal(advanceTutorialStep(current, event), expected, `${current} + ${event}`);
  assert.equal(advanceTutorialStep("schedule.delete.menu", "deleteMenuOpened"), "schedule.delete.action");
  assert.equal(advanceTutorialStep("schedule.delete.action", "deleteDialogOpened"), "schedule.delete.confirm");
});

test("temporary tutorial repository is cleared without touching browser storage", async () => {
  const repository = new MemoryScheduleRepository();
  const exercise = { id: "exercise", nome: "Temporary", ano: 2026, mes: 11, dias: [], pessoas: [], cargos: [], times: [], escalacoesTime: [], atribuicoes: [], ligacoes: [], posicoesPorData: {}, criadoEm: "", atualizadoEm: "" };
  await repository.criarInicial(exercise);
  await repository.salvarRascunho(exercise.id, "draft");
  assert.equal((await repository.listar()).length, 1);
  assert.equal(await repository.obterRascunho(exercise.id), "draft");
  repository.clear();
  assert.deepEqual(await repository.listar(), []);
  assert.equal(await repository.obterRascunho(exercise.id), undefined);
});
