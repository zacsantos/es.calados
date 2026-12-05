export const TUTORIAL_STEPS = [
  { id: "create", target: "schedule-create", instruction: "tutorial.step.create" },
  { id: "rename.open", target: "schedule-rename", instruction: "tutorial.step.renameOpen" },
  { id: "rename.menu", target: "scale-actions-menu", instruction: "tutorial.step.renameMenu" },
  { id: "rename.action", target: "schedule-rename-menu-item", instruction: "tutorial.step.renameAction" },
  { id: "rename.save", target: "schedule-rename-input", instruction: "tutorial.step.renameSave" },
  { id: "calendar.day", target: "calendar-day", instruction: "tutorial.step.day" },
  { id: "people.open", target: "calendar-add-people", instruction: "tutorial.step.people" },
  { id: "assignment.save", target: "assignment-card", instruction: "tutorial.step.assignment" },
  { id: "team.open", target: "team-tab", instruction: "tutorial.step.teamTab" },
  { id: "team.name", target: "team-identity", instruction: "tutorial.step.teamName" },
  { id: "team.member1.person", target: "team-member-person", instruction: "tutorial.step.teamPerson" },
  { id: "team.member1.role", target: "team-member-role", instruction: "tutorial.step.teamRole" },
  { id: "team.member2.add", target: "team-add-member", instruction: "tutorial.step.teamAddSecond" },
  { id: "team.member2.person", target: "team-member-person", instruction: "tutorial.step.teamSecondPerson" },
  { id: "team.member2.role", target: "team-member-role", instruction: "tutorial.step.teamSecondRole" },
  { id: "team.save", target: "team-submit", instruction: "tutorial.step.teamSave" },
  { id: "team.assign.open", target: "team-assign-open", instruction: "tutorial.step.teamAssignOpen" },
  { id: "team.assign.day", target: "team-assignment-day", instruction: "tutorial.step.teamAssignDay" },
  { id: "team.assign.save", target: "team-assign-save", instruction: "tutorial.step.teamAssignSave" },
  { id: "results.open", target: "results-tab", instruction: "tutorial.step.results" },
  { id: "results.table", target: "results-table", instruction: "tutorial.step.table" },
  { id: "results.graph", target: "results-graph", instruction: "tutorial.step.graph" },
  { id: "graph.link.first", target: "graph-node", instruction: "tutorial.step.linkFirst" },
  { id: "graph.link.second", target: "graph-node", instruction: "tutorial.step.linkSecond" },
  { id: "graph.move", target: "graph-node", instruction: "tutorial.step.move" },
  { id: "graph.zoom.in", target: "graph-zoom-in", instruction: "tutorial.step.zoomIn" },
  { id: "graph.zoom.out", target: "graph-zoom-out", instruction: "tutorial.step.zoomOut" },
  { id: "graph.filter.open", target: "graph-filter-open", instruction: "tutorial.step.filterOpen" },
  { id: "graph.filter.toggle", target: "graph-filter-toggle", instruction: "tutorial.step.filterToggle" },
  { id: "graph.settings.open", target: "graph-settings-open", instruction: "tutorial.step.settingsOpen" },
  { id: "graph.settings.toggle", target: "graph-settings-toggle", instruction: "tutorial.step.settingsToggle" },
  { id: "graph.link.remove", target: "graph-link-remove", instruction: "tutorial.step.linkRemove" },
  { id: "schedule.delete.open", target: "schedule-delete", instruction: "tutorial.step.deleteOpen" },
  { id: "schedule.delete.menu", target: "scale-actions-menu", instruction: "tutorial.step.deleteMenu" },
  { id: "schedule.delete.action", target: "schedule-delete-menu-item", instruction: "tutorial.step.deleteAction" },
  { id: "schedule.delete.confirm", target: "schedule-delete-confirm", instruction: "tutorial.step.deleteConfirm" },
  { id: "complete", target: "", instruction: "tutorial.step.complete" },
] as const;

export type TutorialStepId = typeof TUTORIAL_STEPS[number]["id"];
export type TutorialEvent =
  | "scheduleCreated" | "renameOpened" | "scheduleRenamed" | "daySelected" | "peopleOpened" | "assignmentSaved"
  | "teamTabOpened" | "teamMemberAdded" | "teamMemberPersonValid" | "teamMemberRoleValid" | "teamSaved"
  | "teamAssignOpened" | "teamDaySelected" | "teamAssigned" | "resultsOpened" | "spreadsheetOpened" | "graphOpened"
  | "graphLinkStarted" | "graphLinked" | "graphMoved" | "graphZoomIn" | "graphZoomOut" | "graphFilterOpened"
  | "graphFilterChanged" | "graphSettingsOpened" | "graphSettingsChanged" | "graphLinkRemoved" | "scheduleDeleted"
  | "renameMenuOpened" | "deleteMenuOpened" | "deleteDialogOpened";

const NEXT: Partial<Record<TutorialStepId, Partial<Record<TutorialEvent, TutorialStepId>>>> = {
  create: { scheduleCreated: "rename.open" },
  "rename.open": { renameOpened: "rename.save" },
  "rename.menu": { renameMenuOpened: "rename.action" },
  "rename.action": { renameOpened: "rename.save" },
  "rename.save": { scheduleRenamed: "calendar.day" },
  "calendar.day": { daySelected: "people.open" },
  "people.open": { peopleOpened: "assignment.save" },
  "assignment.save": { assignmentSaved: "team.open" },
  "team.open": { teamTabOpened: "team.name" },
  "team.name": { teamMemberAdded: "team.member1.person" },
  "team.member1.person": { teamMemberPersonValid: "team.member1.role" },
  "team.member1.role": { teamMemberRoleValid: "team.member2.add" },
  "team.member2.add": { teamMemberAdded: "team.member2.person" },
  "team.member2.person": { teamMemberPersonValid: "team.member2.role" },
  "team.member2.role": { teamMemberRoleValid: "team.save" },
  "team.save": { teamSaved: "team.assign.open" },
  "team.assign.open": { teamAssignOpened: "team.assign.day" },
  "team.assign.day": { teamDaySelected: "team.assign.save" },
  "team.assign.save": { teamAssigned: "results.open" },
  "results.open": { resultsOpened: "results.table" },
  "results.table": { spreadsheetOpened: "results.graph" },
  "results.graph": { graphOpened: "graph.link.first" },
  "graph.link.first": { graphLinkStarted: "graph.link.second" },
  "graph.link.second": { graphLinked: "graph.move" },
  "graph.move": { graphMoved: "graph.zoom.in" },
  "graph.zoom.in": { graphZoomIn: "graph.zoom.out" },
  "graph.zoom.out": { graphZoomOut: "graph.filter.open" },
  "graph.filter.open": { graphFilterOpened: "graph.filter.toggle" },
  "graph.filter.toggle": { graphFilterChanged: "graph.settings.open" },
  "graph.settings.open": { graphSettingsOpened: "graph.settings.toggle" },
  "graph.settings.toggle": { graphSettingsChanged: "graph.link.remove" },
  "graph.link.remove": { graphLinkRemoved: "schedule.delete.open" },
  "schedule.delete.open": { deleteDialogOpened: "schedule.delete.confirm" },
  "schedule.delete.menu": { deleteMenuOpened: "schedule.delete.action" },
  "schedule.delete.action": { deleteDialogOpened: "schedule.delete.confirm" },
  "schedule.delete.confirm": { scheduleDeleted: "complete" },
};

export function advanceTutorialStep(current: TutorialStepId, event: TutorialEvent): TutorialStepId {
  return NEXT[current]?.[event] ?? current;
}

export function tutorialStepIndex(step: TutorialStepId): number {
  return TUTORIAL_STEPS.findIndex(item => item.id === step);
}
