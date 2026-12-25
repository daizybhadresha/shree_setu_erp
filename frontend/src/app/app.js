import { Component, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { forkJoin } from 'rxjs';
import { ApiService } from './api.service';
import { MasterDataPanelComponent, } from './master-data-panel.component';
import * as i0 from "@angular/core";
import * as i1 from "@angular/forms";
import * as i2 from "@angular/common";
const _forTrack0 = ($index, $item) => $item.id;
function App_Conditional_0_Conditional_8_Template(rf, ctx) { if (rf & 1) {
    i0.ɵɵelementStart(0, "div", 4);
    i0.ɵɵtext(1);
    i0.ɵɵelementEnd();
} if (rf & 2) {
    const ctx_r1 = i0.ɵɵnextContext(2);
    i0.ɵɵadvance();
    i0.ɵɵtextInterpolate(ctx_r1.error());
} }
function App_Conditional_0_Template(rf, ctx) { if (rf & 1) {
    const _r1 = i0.ɵɵgetCurrentView();
    i0.ɵɵelementStart(0, "main", 0)(1, "section", 1)(2, "p", 2);
    i0.ɵɵtext(3, "SHREE SETU");
    i0.ɵɵelementEnd();
    i0.ɵɵelementStart(4, "h1");
    i0.ɵɵtext(5, "Sign in");
    i0.ɵɵelementEnd();
    i0.ɵɵelementStart(6, "p", 3);
    i0.ɵɵtext(7, "Record and review inward receipts.");
    i0.ɵɵelementEnd();
    i0.ɵɵconditionalCreate(8, App_Conditional_0_Conditional_8_Template, 2, 1, "div", 4);
    i0.ɵɵelementStart(9, "form", 5);
    i0.ɵɵlistener("ngSubmit", function App_Conditional_0_Template_form_ngSubmit_9_listener() { i0.ɵɵrestoreView(_r1); const ctx_r1 = i0.ɵɵnextContext(); return i0.ɵɵresetView(ctx_r1.login()); });
    i0.ɵɵelementStart(10, "label");
    i0.ɵɵtext(11, "Organisation");
    i0.ɵɵelementStart(12, "input", 6);
    i0.ɵɵcontrolCreate();
    i0.ɵɵtwoWayListener("ngModelChange", function App_Conditional_0_Template_input_ngModelChange_12_listener($event) { i0.ɵɵrestoreView(_r1); const ctx_r1 = i0.ɵɵnextContext(); i0.ɵɵtwoWayBindingSet(ctx_r1.organisation, $event) || (ctx_r1.organisation = $event); return i0.ɵɵresetView($event); });
    i0.ɵɵelementEnd()();
    i0.ɵɵelementStart(13, "label");
    i0.ɵɵtext(14, "Email");
    i0.ɵɵelementStart(15, "input", 7);
    i0.ɵɵcontrolCreate();
    i0.ɵɵtwoWayListener("ngModelChange", function App_Conditional_0_Template_input_ngModelChange_15_listener($event) { i0.ɵɵrestoreView(_r1); const ctx_r1 = i0.ɵɵnextContext(); i0.ɵɵtwoWayBindingSet(ctx_r1.loginEmail, $event) || (ctx_r1.loginEmail = $event); return i0.ɵɵresetView($event); });
    i0.ɵɵelementEnd()();
    i0.ɵɵelementStart(16, "label");
    i0.ɵɵtext(17, "Password");
    i0.ɵɵelementStart(18, "input", 8);
    i0.ɵɵcontrolCreate();
    i0.ɵɵtwoWayListener("ngModelChange", function App_Conditional_0_Template_input_ngModelChange_18_listener($event) { i0.ɵɵrestoreView(_r1); const ctx_r1 = i0.ɵɵnextContext(); i0.ɵɵtwoWayBindingSet(ctx_r1.loginPassword, $event) || (ctx_r1.loginPassword = $event); return i0.ɵɵresetView($event); });
    i0.ɵɵelementEnd()();
    i0.ɵɵelementStart(19, "button", 9);
    i0.ɵɵtext(20);
    i0.ɵɵelementEnd()()()();
} if (rf & 2) {
    const ctx_r1 = i0.ɵɵnextContext();
    i0.ɵɵadvance(8);
    i0.ɵɵconditional(ctx_r1.error() ? 8 : -1);
    i0.ɵɵadvance(4);
    i0.ɵɵtwoWayProperty("ngModel", ctx_r1.organisation);
    i0.ɵɵcontrol();
    i0.ɵɵadvance(3);
    i0.ɵɵtwoWayProperty("ngModel", ctx_r1.loginEmail);
    i0.ɵɵcontrol();
    i0.ɵɵadvance(3);
    i0.ɵɵtwoWayProperty("ngModel", ctx_r1.loginPassword);
    i0.ɵɵcontrol();
    i0.ɵɵadvance();
    i0.ɵɵproperty("disabled", ctx_r1.loginBusy);
    i0.ɵɵadvance();
    i0.ɵɵtextInterpolate(ctx_r1.loginBusy ? "Signing in..." : "Sign in");
} }
function App_Conditional_1_For_23_Conditional_2_Template(rf, ctx) { if (rf & 1) {
    i0.ɵɵnamespaceSVG();
    i0.ɵɵelement(0, "path", 31);
} }
function App_Conditional_1_For_23_Conditional_3_Template(rf, ctx) { if (rf & 1) {
    i0.ɵɵnamespaceSVG();
    i0.ɵɵelement(0, "path", 33)(1, "path", 34);
} }
function App_Conditional_1_For_23_Conditional_4_Template(rf, ctx) { if (rf & 1) {
    i0.ɵɵnamespaceSVG();
    i0.ɵɵelement(0, "circle", 35)(1, "path", 36);
} }
function App_Conditional_1_For_23_Conditional_5_Template(rf, ctx) { if (rf & 1) {
    i0.ɵɵnamespaceSVG();
    i0.ɵɵelement(0, "path", 37)(1, "path", 38);
} }
function App_Conditional_1_For_23_Conditional_8_Template(rf, ctx) { if (rf & 1) {
    i0.ɵɵelementStart(0, "span", 32);
    i0.ɵɵtext(1);
    i0.ɵɵelementEnd();
} if (rf & 2) {
    const ctx_r1 = i0.ɵɵnextContext(3);
    i0.ɵɵadvance();
    i0.ɵɵtextInterpolate(ctx_r1.pendingChallans());
} }
function App_Conditional_1_For_23_Template(rf, ctx) { if (rf & 1) {
    const _r4 = i0.ɵɵgetCurrentView();
    i0.ɵɵelementStart(0, "button", 29);
    i0.ɵɵlistener("click", function App_Conditional_1_For_23_Template_button_click_0_listener() { const item_r5 = i0.ɵɵrestoreView(_r4).$implicit; const ctx_r1 = i0.ɵɵnextContext(2); return i0.ɵɵresetView(ctx_r1.selectPage(item_r5.id)); });
    i0.ɵɵnamespaceSVG();
    i0.ɵɵelementStart(1, "svg", 30);
    i0.ɵɵconditionalCreate(2, App_Conditional_1_For_23_Conditional_2_Template, 1, 0, "path", 31);
    i0.ɵɵconditionalCreate(3, App_Conditional_1_For_23_Conditional_3_Template, 2, 0);
    i0.ɵɵconditionalCreate(4, App_Conditional_1_For_23_Conditional_4_Template, 2, 0);
    i0.ɵɵconditionalCreate(5, App_Conditional_1_For_23_Conditional_5_Template, 2, 0);
    i0.ɵɵelementEnd();
    i0.ɵɵnamespaceHTML();
    i0.ɵɵelementStart(6, "span");
    i0.ɵɵtext(7);
    i0.ɵɵelementEnd();
    i0.ɵɵconditionalCreate(8, App_Conditional_1_For_23_Conditional_8_Template, 2, 1, "span", 32);
    i0.ɵɵelementEnd();
} if (rf & 2) {
    const item_r5 = ctx.$implicit;
    const ctx_r1 = i0.ɵɵnextContext(2);
    i0.ɵɵclassProp("sidebar-link--active", ctx_r1.activePage() === item_r5.id);
    i0.ɵɵattribute("aria-current", ctx_r1.activePage() === item_r5.id ? "page" : null);
    i0.ɵɵadvance(2);
    i0.ɵɵconditional(item_r5.id === "home" ? 2 : -1);
    i0.ɵɵadvance();
    i0.ɵɵconditional(item_r5.id === "inward" ? 3 : -1);
    i0.ɵɵadvance();
    i0.ɵɵconditional(item_r5.id === "parties" ? 4 : -1);
    i0.ɵɵadvance();
    i0.ɵɵconditional(item_r5.id === "factories" ? 5 : -1);
    i0.ɵɵadvance(2);
    i0.ɵɵtextInterpolate(item_r5.label);
    i0.ɵɵadvance();
    i0.ɵɵconditional(item_r5.id === "inward" && ctx_r1.pendingChallans() > 0 ? 8 : -1);
} }
function App_Conditional_1_Conditional_33_Template(rf, ctx) { if (rf & 1) {
    i0.ɵɵelementStart(0, "p", 3);
    i0.ɵɵtext(1, "Loading...");
    i0.ɵɵelementEnd();
} }
function App_Conditional_1_Conditional_34_Template(rf, ctx) { if (rf & 1) {
    i0.ɵɵelementStart(0, "div", 4);
    i0.ɵɵtext(1);
    i0.ɵɵelementEnd();
} if (rf & 2) {
    const ctx_r1 = i0.ɵɵnextContext(2);
    i0.ɵɵadvance();
    i0.ɵɵtextInterpolate(ctx_r1.error());
} }
function App_Conditional_1_Conditional_35_Template(rf, ctx) { if (rf & 1) {
    i0.ɵɵelementStart(0, "div", 26);
    i0.ɵɵtext(1);
    i0.ɵɵelementEnd();
} if (rf & 2) {
    const ctx_r1 = i0.ɵɵnextContext(2);
    i0.ɵɵadvance();
    i0.ɵɵtextInterpolate(ctx_r1.success());
} }
function App_Conditional_1_Conditional_36_Template(rf, ctx) { if (rf & 1) {
    const _r6 = i0.ɵɵgetCurrentView();
    i0.ɵɵelementStart(0, "section", 27)(1, "div")(2, "p");
    i0.ɵɵtext(3, "OVERVIEW");
    i0.ɵɵelementEnd();
    i0.ɵɵelementStart(4, "h1");
    i0.ɵɵtext(5, "Inward dashboard");
    i0.ɵɵelementEnd();
    i0.ɵɵelementStart(6, "span", 39);
    i0.ɵɵtext(7, "A quick view of goods received and records needing follow-up.");
    i0.ɵɵelementEnd()();
    i0.ɵɵelementStart(8, "button", 40);
    i0.ɵɵlistener("click", function App_Conditional_1_Conditional_36_Template_button_click_8_listener() { i0.ɵɵrestoreView(_r6); const ctx_r1 = i0.ɵɵnextContext(2); return i0.ɵɵresetView(ctx_r1.openModal()); });
    i0.ɵɵtext(9, "+ Record inward");
    i0.ɵɵelementEnd()();
    i0.ɵɵelementStart(10, "section", 41)(11, "article", 42)(12, "span", 43);
    i0.ɵɵnamespaceSVG();
    i0.ɵɵelementStart(13, "svg", 44);
    i0.ɵɵelement(14, "path", 45)(15, "path", 46);
    i0.ɵɵelementEnd()();
    i0.ɵɵnamespaceHTML();
    i0.ɵɵelementStart(16, "div")(17, "small");
    i0.ɵɵtext(18, "Total receipts");
    i0.ɵɵelementEnd();
    i0.ɵɵelementStart(19, "strong");
    i0.ɵɵtext(20);
    i0.ɵɵpipe(21, "number");
    i0.ɵɵelementEnd();
    i0.ɵɵelementStart(22, "span");
    i0.ɵɵtext(23, "records in the workspace");
    i0.ɵɵelementEnd()()();
    i0.ɵɵelementStart(24, "article", 42)(25, "span", 47);
    i0.ɵɵnamespaceSVG();
    i0.ɵɵelementStart(26, "svg", 44);
    i0.ɵɵelement(27, "rect", 48)(28, "path", 49);
    i0.ɵɵelementEnd()();
    i0.ɵɵnamespaceHTML();
    i0.ɵɵelementStart(29, "div")(30, "small");
    i0.ɵɵtext(31, "Received today");
    i0.ɵɵelementEnd();
    i0.ɵɵelementStart(32, "strong");
    i0.ɵɵtext(33);
    i0.ɵɵpipe(34, "number");
    i0.ɵɵelementEnd();
    i0.ɵɵelementStart(35, "span");
    i0.ɵɵtext(36, "receipts dated today");
    i0.ɵɵelementEnd()()();
    i0.ɵɵelementStart(37, "article", 42)(38, "span", 50);
    i0.ɵɵnamespaceSVG();
    i0.ɵɵelementStart(39, "svg", 44);
    i0.ɵɵelement(40, "path", 51)(41, "path", 52);
    i0.ɵɵelementEnd()();
    i0.ɵɵnamespaceHTML();
    i0.ɵɵelementStart(42, "div")(43, "small");
    i0.ɵɵtext(44, "Pieces received");
    i0.ɵɵelementEnd();
    i0.ɵɵelementStart(45, "strong");
    i0.ɵɵtext(46);
    i0.ɵɵpipe(47, "number");
    i0.ɵɵelementEnd();
    i0.ɵɵelementStart(48, "span");
    i0.ɵɵtext(49, "across all receipt bales");
    i0.ɵɵelementEnd()()();
    i0.ɵɵelementStart(50, "article", 42)(51, "span", 53);
    i0.ɵɵnamespaceSVG();
    i0.ɵɵelementStart(52, "svg", 44);
    i0.ɵɵelement(53, "path", 54)(54, "path", 55);
    i0.ɵɵelementEnd()();
    i0.ɵɵnamespaceHTML();
    i0.ɵɵelementStart(55, "div")(56, "small");
    i0.ɵɵtext(57, "Challan follow-up");
    i0.ɵɵelementEnd();
    i0.ɵɵelementStart(58, "strong");
    i0.ɵɵtext(59);
    i0.ɵɵpipe(60, "number");
    i0.ɵɵelementEnd();
    i0.ɵɵelementStart(61, "span");
    i0.ɵɵtext(62, "receipts without a challan number");
    i0.ɵɵelementEnd()()()();
} if (rf & 2) {
    const ctx_r1 = i0.ɵɵnextContext(2);
    i0.ɵɵadvance(20);
    i0.ɵɵtextInterpolate(i0.ɵɵpipeBind1(21, 4, ctx_r1.totalReceipts()));
    i0.ɵɵadvance(13);
    i0.ɵɵtextInterpolate(i0.ɵɵpipeBind1(34, 6, ctx_r1.todayReceipts()));
    i0.ɵɵadvance(13);
    i0.ɵɵtextInterpolate(i0.ɵɵpipeBind1(47, 8, ctx_r1.totalPieces()));
    i0.ɵɵadvance(13);
    i0.ɵɵtextInterpolate(i0.ɵɵpipeBind1(60, 10, ctx_r1.pendingChallans()));
} }
function App_Conditional_1_Conditional_37_Template(rf, ctx) { if (rf & 1) {
    const _r7 = i0.ɵɵgetCurrentView();
    i0.ɵɵelementStart(0, "section", 27)(1, "div")(2, "p");
    i0.ɵɵtext(3, "RECEIVING DESK");
    i0.ɵɵelementEnd();
    i0.ɵɵelementStart(4, "h1");
    i0.ɵɵtext(5, "Inward receipts");
    i0.ɵɵelementEnd();
    i0.ɵɵelementStart(6, "span", 39);
    i0.ɵɵtext(7, "Browse all recorded inward entries.");
    i0.ɵɵelementEnd()();
    i0.ɵɵelementStart(8, "button", 40);
    i0.ɵɵlistener("click", function App_Conditional_1_Conditional_37_Template_button_click_8_listener() { i0.ɵɵrestoreView(_r7); const ctx_r1 = i0.ɵɵnextContext(2); return i0.ɵɵresetView(ctx_r1.openModal()); });
    i0.ɵɵtext(9, "+ Record inward");
    i0.ɵɵelementEnd()();
} }
function App_Conditional_1_Conditional_38_Template(rf, ctx) { if (rf & 1) {
    const _r8 = i0.ɵɵgetCurrentView();
    i0.ɵɵelementStart(0, "section", 27)(1, "div")(2, "p");
    i0.ɵɵtext(3, "BUSINESS DIRECTORY");
    i0.ɵɵelementEnd();
    i0.ɵɵelementStart(4, "h1");
    i0.ɵɵtext(5, "Parties");
    i0.ɵɵelementEnd();
    i0.ɵɵelementStart(6, "span", 39);
    i0.ɵɵtext(7, "Manage party details used on inward receipts.");
    i0.ɵɵelementEnd()()();
    i0.ɵɵelementStart(8, "app-master-data-panel", 56);
    i0.ɵɵlistener("save", function App_Conditional_1_Conditional_38_Template_app_master_data_panel_save_8_listener() { i0.ɵɵrestoreView(_r8); const ctx_r1 = i0.ɵɵnextContext(2); return i0.ɵɵresetView(ctx_r1.saveParty()); })("edit", function App_Conditional_1_Conditional_38_Template_app_master_data_panel_edit_8_listener($event) { i0.ɵɵrestoreView(_r8); const ctx_r1 = i0.ɵɵnextContext(2); return i0.ɵɵresetView(ctx_r1.editParty($event.id)); })("cancel", function App_Conditional_1_Conditional_38_Template_app_master_data_panel_cancel_8_listener() { i0.ɵɵrestoreView(_r8); const ctx_r1 = i0.ɵɵnextContext(2); return i0.ɵɵresetView(ctx_r1.cancelPartyEdit()); });
    i0.ɵɵelementEnd();
} if (rf & 2) {
    const ctx_r1 = i0.ɵɵnextContext(2);
    i0.ɵɵadvance(8);
    i0.ɵɵproperty("fields", ctx_r1.partyFields)("entries", ctx_r1.partyPanelEntries())("model", ctx_r1.partyForm)("saving", ctx_r1.partySaving())("canEdit", ctx_r1.user()?.role === "admin")("editing", ctx_r1.editingPartyId() !== null)("submitLabel", ctx_r1.editingPartyId() ? "Update party" : "Add party");
} }
function App_Conditional_1_Conditional_39_Template(rf, ctx) { if (rf & 1) {
    const _r9 = i0.ɵɵgetCurrentView();
    i0.ɵɵelementStart(0, "section", 27)(1, "div")(2, "p");
    i0.ɵɵtext(3, "WORKSPACE DIRECTORY");
    i0.ɵɵelementEnd();
    i0.ɵɵelementStart(4, "h1");
    i0.ɵɵtext(5, "Factories");
    i0.ɵɵelementEnd();
    i0.ɵɵelementStart(6, "span", 39);
    i0.ɵɵtext(7, "Manage receiving locations and their addresses.");
    i0.ɵɵelementEnd()()();
    i0.ɵɵelementStart(8, "app-master-data-panel", 57);
    i0.ɵɵlistener("save", function App_Conditional_1_Conditional_39_Template_app_master_data_panel_save_8_listener() { i0.ɵɵrestoreView(_r9); const ctx_r1 = i0.ɵɵnextContext(2); return i0.ɵɵresetView(ctx_r1.saveFactory()); })("edit", function App_Conditional_1_Conditional_39_Template_app_master_data_panel_edit_8_listener($event) { i0.ɵɵrestoreView(_r9); const ctx_r1 = i0.ɵɵnextContext(2); return i0.ɵɵresetView(ctx_r1.editFactory($event.id)); })("cancel", function App_Conditional_1_Conditional_39_Template_app_master_data_panel_cancel_8_listener() { i0.ɵɵrestoreView(_r9); const ctx_r1 = i0.ɵɵnextContext(2); return i0.ɵɵresetView(ctx_r1.cancelFactoryEdit()); });
    i0.ɵɵelementEnd();
} if (rf & 2) {
    const ctx_r1 = i0.ɵɵnextContext(2);
    i0.ɵɵadvance(8);
    i0.ɵɵproperty("fields", ctx_r1.factoryFields)("entries", ctx_r1.factoryPanelEntries())("model", ctx_r1.factoryForm)("saving", ctx_r1.factorySaving())("canEdit", ctx_r1.user()?.role === "admin")("editing", ctx_r1.editingFactoryId() !== null)("submitLabel", ctx_r1.editingFactoryId() ? "Update factory" : "Add factory");
} }
function App_Conditional_1_Conditional_40_Conditional_0_Template(rf, ctx) { if (rf & 1) {
    const _r10 = i0.ɵɵgetCurrentView();
    i0.ɵɵelementStart(0, "div", 58)(1, "div")(2, "p");
    i0.ɵɵtext(3, "RECEIVING DESK");
    i0.ɵɵelementEnd();
    i0.ɵɵelementStart(4, "h2");
    i0.ɵɵtext(5, "Recent inward receipts");
    i0.ɵɵelementEnd()();
    i0.ɵɵelementStart(6, "button", 61);
    i0.ɵɵlistener("click", function App_Conditional_1_Conditional_40_Conditional_0_Template_button_click_6_listener() { i0.ɵɵrestoreView(_r10); const ctx_r1 = i0.ɵɵnextContext(3); return i0.ɵɵresetView(ctx_r1.selectPage("inward")); });
    i0.ɵɵtext(7, "View all receipts ");
    i0.ɵɵelementStart(8, "span", 62);
    i0.ɵɵtext(9, "\u2192");
    i0.ɵɵelementEnd()()();
} }
function App_Conditional_1_Conditional_40_Conditional_1_Template(rf, ctx) { if (rf & 1) {
    const _r11 = i0.ɵɵgetCurrentView();
    i0.ɵɵelementStart(0, "div", 59)(1, "input", 63);
    i0.ɵɵlistener("input", function App_Conditional_1_Conditional_40_Conditional_1_Template_input_input_1_listener($event) { i0.ɵɵrestoreView(_r11); const ctx_r1 = i0.ɵɵnextContext(3); return i0.ɵɵresetView(ctx_r1.search.set($event.target.value)); });
    i0.ɵɵelementEnd();
    i0.ɵɵelementStart(2, "span");
    i0.ɵɵtext(3);
    i0.ɵɵelementEnd()();
} if (rf & 2) {
    const ctx_r1 = i0.ɵɵnextContext(3);
    i0.ɵɵadvance();
    i0.ɵɵproperty("value", ctx_r1.search());
    i0.ɵɵadvance(2);
    i0.ɵɵtextInterpolate1("", ctx_r1.filteredReceipts().length, " records");
} }
function App_Conditional_1_Conditional_40_For_24_Conditional_17_Template(rf, ctx) { if (rf & 1) {
    i0.ɵɵelementStart(0, "small", 65);
    i0.ɵɵtext(1);
    i0.ɵɵpipe(2, "date");
    i0.ɵɵelementEnd();
} if (rf & 2) {
    const receipt_r13 = i0.ɵɵnextContext().$implicit;
    i0.ɵɵadvance();
    i0.ɵɵtextInterpolate(i0.ɵɵpipeBind2(2, 1, receipt_r13.challan_date, "mediumDate"));
} }
function App_Conditional_1_Conditional_40_For_24_Template(rf, ctx) { if (rf & 1) {
    const _r12 = i0.ɵɵgetCurrentView();
    i0.ɵɵelementStart(0, "tr")(1, "td")(2, "strong");
    i0.ɵɵtext(3);
    i0.ɵɵelementEnd()();
    i0.ɵɵelementStart(4, "td");
    i0.ɵɵtext(5);
    i0.ɵɵelementEnd();
    i0.ɵɵelementStart(6, "td");
    i0.ɵɵtext(7);
    i0.ɵɵelementEnd();
    i0.ɵɵelementStart(8, "td");
    i0.ɵɵtext(9);
    i0.ɵɵelementEnd();
    i0.ɵɵelementStart(10, "td");
    i0.ɵɵtext(11);
    i0.ɵɵelementEnd();
    i0.ɵɵelementStart(12, "td");
    i0.ɵɵtext(13);
    i0.ɵɵelementEnd();
    i0.ɵɵelementStart(14, "td")(15, "span", 64);
    i0.ɵɵtext(16);
    i0.ɵɵelementEnd();
    i0.ɵɵconditionalCreate(17, App_Conditional_1_Conditional_40_For_24_Conditional_17_Template, 3, 4, "small", 65);
    i0.ɵɵelementEnd();
    i0.ɵɵelementStart(18, "td")(19, "button", 61);
    i0.ɵɵlistener("click", function App_Conditional_1_Conditional_40_For_24_Template_button_click_19_listener() { const receipt_r13 = i0.ɵɵrestoreView(_r12).$implicit; const ctx_r1 = i0.ɵɵnextContext(3); return i0.ɵɵresetView(ctx_r1.openChallanEditor(receipt_r13)); });
    i0.ɵɵtext(20);
    i0.ɵɵelementEnd()()();
} if (rf & 2) {
    const receipt_r13 = ctx.$implicit;
    const ctx_r1 = i0.ɵɵnextContext(3);
    i0.ɵɵadvance(3);
    i0.ɵɵtextInterpolate(receipt_r13.receipt_number);
    i0.ɵɵadvance(2);
    i0.ɵɵtextInterpolate(ctx_r1.partyName(receipt_r13.party_id));
    i0.ɵɵadvance(2);
    i0.ɵɵtextInterpolate(receipt_r13.receipt_date);
    i0.ɵɵadvance(2);
    i0.ɵɵtextInterpolate(receipt_r13.lr_number);
    i0.ɵɵadvance(2);
    i0.ɵɵtextInterpolate(receipt_r13.lines.length);
    i0.ɵɵadvance(2);
    i0.ɵɵtextInterpolate(ctx_r1.receiptPieces(receipt_r13));
    i0.ɵɵadvance(2);
    i0.ɵɵclassProp("challan-pill--pending", !receipt_r13.challan_number);
    i0.ɵɵadvance();
    i0.ɵɵtextInterpolate(receipt_r13.challan_number || "Pending");
    i0.ɵɵadvance();
    i0.ɵɵconditional(receipt_r13.challan_date ? 17 : -1);
    i0.ɵɵadvance(3);
    i0.ɵɵtextInterpolate(receipt_r13.challan_number ? "Edit" : "Add challan");
} }
function App_Conditional_1_Conditional_40_ForEmpty_25_Template(rf, ctx) { if (rf & 1) {
    i0.ɵɵelementStart(0, "tr")(1, "td", 66);
    i0.ɵɵtext(2, "No inward receipts recorded.");
    i0.ɵɵelementEnd()();
} }
function App_Conditional_1_Conditional_40_Template(rf, ctx) { if (rf & 1) {
    i0.ɵɵconditionalCreate(0, App_Conditional_1_Conditional_40_Conditional_0_Template, 10, 0, "div", 58)(1, App_Conditional_1_Conditional_40_Conditional_1_Template, 4, 2, "div", 59);
    i0.ɵɵelementStart(2, "div", 60)(3, "table")(4, "thead")(5, "tr")(6, "th");
    i0.ɵɵtext(7, "Receipt");
    i0.ɵɵelementEnd();
    i0.ɵɵelementStart(8, "th");
    i0.ɵɵtext(9, "Party");
    i0.ɵɵelementEnd();
    i0.ɵɵelementStart(10, "th");
    i0.ɵɵtext(11, "Date");
    i0.ɵɵelementEnd();
    i0.ɵɵelementStart(12, "th");
    i0.ɵɵtext(13, "LR");
    i0.ɵɵelementEnd();
    i0.ɵɵelementStart(14, "th");
    i0.ɵɵtext(15, "Bales");
    i0.ɵɵelementEnd();
    i0.ɵɵelementStart(16, "th");
    i0.ɵɵtext(17, "Pieces");
    i0.ɵɵelementEnd();
    i0.ɵɵelementStart(18, "th");
    i0.ɵɵtext(19, "Challan");
    i0.ɵɵelementEnd();
    i0.ɵɵelementStart(20, "th");
    i0.ɵɵtext(21, "Actions");
    i0.ɵɵelementEnd()()();
    i0.ɵɵelementStart(22, "tbody");
    i0.ɵɵrepeaterCreate(23, App_Conditional_1_Conditional_40_For_24_Template, 21, 11, "tr", null, _forTrack0, false, App_Conditional_1_Conditional_40_ForEmpty_25_Template, 3, 0, "tr");
    i0.ɵɵelementEnd()()();
} if (rf & 2) {
    const ctx_r1 = i0.ɵɵnextContext(2);
    i0.ɵɵconditional(ctx_r1.activePage() === "home" ? 0 : 1);
    i0.ɵɵadvance(23);
    i0.ɵɵrepeater(ctx_r1.activePage() === "home" ? ctx_r1.filteredReceipts().slice(0, 6) : ctx_r1.filteredReceipts());
} }
function App_Conditional_1_Conditional_41_For_14_Template(rf, ctx) { if (rf & 1) {
    i0.ɵɵelementStart(0, "option", 73);
    i0.ɵɵtext(1);
    i0.ɵɵelementEnd();
} if (rf & 2) {
    const party_r15 = ctx.$implicit;
    i0.ɵɵproperty("value", party_r15.id);
    i0.ɵɵadvance();
    i0.ɵɵtextInterpolate(party_r15.name);
} }
function App_Conditional_1_Conditional_41_For_21_Template(rf, ctx) { if (rf & 1) {
    i0.ɵɵelementStart(0, "option", 73);
    i0.ɵɵtext(1);
    i0.ɵɵelementEnd();
} if (rf & 2) {
    const factory_r16 = ctx.$implicit;
    i0.ɵɵproperty("value", factory_r16.id);
    i0.ɵɵadvance();
    i0.ɵɵtextInterpolate(factory_r16.name);
} }
function App_Conditional_1_Conditional_41_For_28_Template(rf, ctx) { if (rf & 1) {
    i0.ɵɵelementStart(0, "option", 73);
    i0.ɵɵtext(1);
    i0.ɵɵelementEnd();
} if (rf & 2) {
    const item_r17 = ctx.$implicit;
    i0.ɵɵproperty("value", item_r17.id);
    i0.ɵɵadvance();
    i0.ɵɵtextInterpolate(item_r17.name);
} }
function App_Conditional_1_Conditional_41_Conditional_53_Template(rf, ctx) { if (rf & 1) {
    i0.ɵɵelementStart(0, "div", 86);
    i0.ɵɵtext(1);
    i0.ɵɵelementEnd();
} if (rf & 2) {
    const ctx_r1 = i0.ɵɵnextContext(3);
    i0.ɵɵadvance();
    i0.ɵɵtextInterpolate(ctx_r1.error());
} }
function App_Conditional_1_Conditional_41_Template(rf, ctx) { if (rf & 1) {
    const _r14 = i0.ɵɵgetCurrentView();
    i0.ɵɵelementStart(0, "div", 67);
    i0.ɵɵlistener("click", function App_Conditional_1_Conditional_41_Template_div_click_0_listener() { i0.ɵɵrestoreView(_r14); const ctx_r1 = i0.ɵɵnextContext(2); return i0.ɵɵresetView(ctx_r1.closeModal()); });
    i0.ɵɵelementStart(1, "section", 68);
    i0.ɵɵlistener("click", function App_Conditional_1_Conditional_41_Template_section_click_1_listener($event) { return $event.stopPropagation(); });
    i0.ɵɵelementStart(2, "header")(3, "h2");
    i0.ɵɵtext(4, "Record inward");
    i0.ɵɵelementEnd();
    i0.ɵɵelementStart(5, "button", 69);
    i0.ɵɵlistener("click", function App_Conditional_1_Conditional_41_Template_button_click_5_listener() { i0.ɵɵrestoreView(_r14); const ctx_r1 = i0.ɵɵnextContext(2); return i0.ɵɵresetView(ctx_r1.closeModal()); });
    i0.ɵɵtext(6, "\u00D7");
    i0.ɵɵelementEnd()();
    i0.ɵɵelementStart(7, "div", 70)(8, "label");
    i0.ɵɵtext(9, "Party * ");
    i0.ɵɵelementStart(10, "select", 71);
    i0.ɵɵcontrolCreate();
    i0.ɵɵtwoWayListener("ngModelChange", function App_Conditional_1_Conditional_41_Template_select_ngModelChange_10_listener($event) { i0.ɵɵrestoreView(_r14); const ctx_r1 = i0.ɵɵnextContext(2); i0.ɵɵtwoWayBindingSet(ctx_r1.form.party_id, $event) || (ctx_r1.form.party_id = $event); return i0.ɵɵresetView($event); });
    i0.ɵɵelementStart(11, "option", 72);
    i0.ɵɵtext(12, "Select party");
    i0.ɵɵelementEnd();
    i0.ɵɵrepeaterCreate(13, App_Conditional_1_Conditional_41_For_14_Template, 2, 2, "option", 73, _forTrack0);
    i0.ɵɵelementEnd()();
    i0.ɵɵelementStart(15, "label");
    i0.ɵɵtext(16, "Factory * ");
    i0.ɵɵelementStart(17, "select", 74);
    i0.ɵɵcontrolCreate();
    i0.ɵɵtwoWayListener("ngModelChange", function App_Conditional_1_Conditional_41_Template_select_ngModelChange_17_listener($event) { i0.ɵɵrestoreView(_r14); const ctx_r1 = i0.ɵɵnextContext(2); i0.ɵɵtwoWayBindingSet(ctx_r1.form.factory_id, $event) || (ctx_r1.form.factory_id = $event); return i0.ɵɵresetView($event); });
    i0.ɵɵelementStart(18, "option", 72);
    i0.ɵɵtext(19, "Select factory");
    i0.ɵɵelementEnd();
    i0.ɵɵrepeaterCreate(20, App_Conditional_1_Conditional_41_For_21_Template, 2, 2, "option", 73, _forTrack0);
    i0.ɵɵelementEnd()();
    i0.ɵɵelementStart(22, "label");
    i0.ɵɵtext(23, "Item * ");
    i0.ɵɵelementStart(24, "select", 75);
    i0.ɵɵcontrolCreate();
    i0.ɵɵtwoWayListener("ngModelChange", function App_Conditional_1_Conditional_41_Template_select_ngModelChange_24_listener($event) { i0.ɵɵrestoreView(_r14); const ctx_r1 = i0.ɵɵnextContext(2); i0.ɵɵtwoWayBindingSet(ctx_r1.form.item_id, $event) || (ctx_r1.form.item_id = $event); return i0.ɵɵresetView($event); });
    i0.ɵɵelementStart(25, "option", 72);
    i0.ɵɵtext(26, "Select item");
    i0.ɵɵelementEnd();
    i0.ɵɵrepeaterCreate(27, App_Conditional_1_Conditional_41_For_28_Template, 2, 2, "option", 73, _forTrack0);
    i0.ɵɵelementEnd()();
    i0.ɵɵelementStart(29, "label");
    i0.ɵɵtext(30, "Receipt date *");
    i0.ɵɵelementStart(31, "input", 76);
    i0.ɵɵcontrolCreate();
    i0.ɵɵtwoWayListener("ngModelChange", function App_Conditional_1_Conditional_41_Template_input_ngModelChange_31_listener($event) { i0.ɵɵrestoreView(_r14); const ctx_r1 = i0.ɵɵnextContext(2); i0.ɵɵtwoWayBindingSet(ctx_r1.form.receipt_date, $event) || (ctx_r1.form.receipt_date = $event); return i0.ɵɵresetView($event); });
    i0.ɵɵelementEnd()();
    i0.ɵɵelementStart(32, "div", 77)(33, "label");
    i0.ɵɵtext(34, "Bale number *");
    i0.ɵɵelementStart(35, "input", 78);
    i0.ɵɵcontrolCreate();
    i0.ɵɵtwoWayListener("ngModelChange", function App_Conditional_1_Conditional_41_Template_input_ngModelChange_35_listener($event) { i0.ɵɵrestoreView(_r14); const ctx_r1 = i0.ɵɵnextContext(2); i0.ɵɵtwoWayBindingSet(ctx_r1.form.bale_number, $event) || (ctx_r1.form.bale_number = $event); return i0.ɵɵresetView($event); });
    i0.ɵɵelementEnd()();
    i0.ɵɵelementStart(36, "span", 79);
    i0.ɵɵtext(37, "X");
    i0.ɵɵelementEnd();
    i0.ɵɵelementStart(38, "label");
    i0.ɵɵtext(39, "Quantity *");
    i0.ɵɵelementStart(40, "input", 80);
    i0.ɵɵcontrolCreate();
    i0.ɵɵtwoWayListener("ngModelChange", function App_Conditional_1_Conditional_41_Template_input_ngModelChange_40_listener($event) { i0.ɵɵrestoreView(_r14); const ctx_r1 = i0.ɵɵnextContext(2); i0.ɵɵtwoWayBindingSet(ctx_r1.form.quantity_received, $event) || (ctx_r1.form.quantity_received = $event); return i0.ɵɵresetView($event); });
    i0.ɵɵelementEnd()()();
    i0.ɵɵelementStart(41, "label");
    i0.ɵɵtext(42, "LR number *");
    i0.ɵɵelementStart(43, "input", 81);
    i0.ɵɵcontrolCreate();
    i0.ɵɵtwoWayListener("ngModelChange", function App_Conditional_1_Conditional_41_Template_input_ngModelChange_43_listener($event) { i0.ɵɵrestoreView(_r14); const ctx_r1 = i0.ɵɵnextContext(2); i0.ɵɵtwoWayBindingSet(ctx_r1.form.lr_number, $event) || (ctx_r1.form.lr_number = $event); return i0.ɵɵresetView($event); });
    i0.ɵɵelementEnd()();
    i0.ɵɵelementStart(44, "label");
    i0.ɵɵtext(45, "Challan number");
    i0.ɵɵelementStart(46, "input", 82);
    i0.ɵɵcontrolCreate();
    i0.ɵɵtwoWayListener("ngModelChange", function App_Conditional_1_Conditional_41_Template_input_ngModelChange_46_listener($event) { i0.ɵɵrestoreView(_r14); const ctx_r1 = i0.ɵɵnextContext(2); i0.ɵɵtwoWayBindingSet(ctx_r1.form.challan_number, $event) || (ctx_r1.form.challan_number = $event); return i0.ɵɵresetView($event); });
    i0.ɵɵelementEnd()();
    i0.ɵɵelementStart(47, "label");
    i0.ɵɵtext(48, "Challan date");
    i0.ɵɵelementStart(49, "input", 83);
    i0.ɵɵcontrolCreate();
    i0.ɵɵtwoWayListener("ngModelChange", function App_Conditional_1_Conditional_41_Template_input_ngModelChange_49_listener($event) { i0.ɵɵrestoreView(_r14); const ctx_r1 = i0.ɵɵnextContext(2); i0.ɵɵtwoWayBindingSet(ctx_r1.form.challan_date, $event) || (ctx_r1.form.challan_date = $event); return i0.ɵɵresetView($event); });
    i0.ɵɵelementEnd()();
    i0.ɵɵelementStart(50, "label", 84);
    i0.ɵɵtext(51, "Notes");
    i0.ɵɵelementStart(52, "textarea", 85);
    i0.ɵɵcontrolCreate();
    i0.ɵɵtwoWayListener("ngModelChange", function App_Conditional_1_Conditional_41_Template_textarea_ngModelChange_52_listener($event) { i0.ɵɵrestoreView(_r14); const ctx_r1 = i0.ɵɵnextContext(2); i0.ɵɵtwoWayBindingSet(ctx_r1.form.notes, $event) || (ctx_r1.form.notes = $event); return i0.ɵɵresetView($event); });
    i0.ɵɵelementEnd()()();
    i0.ɵɵconditionalCreate(53, App_Conditional_1_Conditional_41_Conditional_53_Template, 2, 1, "div", 86);
    i0.ɵɵelementStart(54, "footer")(55, "button", 87);
    i0.ɵɵlistener("click", function App_Conditional_1_Conditional_41_Template_button_click_55_listener() { i0.ɵɵrestoreView(_r14); const ctx_r1 = i0.ɵɵnextContext(2); return i0.ɵɵresetView(ctx_r1.closeModal()); });
    i0.ɵɵtext(56, "Cancel");
    i0.ɵɵelementEnd();
    i0.ɵɵelementStart(57, "button", 88);
    i0.ɵɵlistener("click", function App_Conditional_1_Conditional_41_Template_button_click_57_listener() { i0.ɵɵrestoreView(_r14); const ctx_r1 = i0.ɵɵnextContext(2); return i0.ɵɵresetView(ctx_r1.saveReceipt()); });
    i0.ɵɵtext(58);
    i0.ɵɵelementEnd()()()();
} if (rf & 2) {
    const ctx_r1 = i0.ɵɵnextContext(2);
    i0.ɵɵadvance(5);
    i0.ɵɵproperty("disabled", ctx_r1.saving());
    i0.ɵɵadvance(5);
    i0.ɵɵtwoWayProperty("ngModel", ctx_r1.form.party_id);
    i0.ɵɵcontrol();
    i0.ɵɵadvance(3);
    i0.ɵɵrepeater(ctx_r1.parties());
    i0.ɵɵadvance(4);
    i0.ɵɵtwoWayProperty("ngModel", ctx_r1.form.factory_id);
    i0.ɵɵcontrol();
    i0.ɵɵadvance(3);
    i0.ɵɵrepeater(ctx_r1.factories());
    i0.ɵɵadvance(4);
    i0.ɵɵtwoWayProperty("ngModel", ctx_r1.form.item_id);
    i0.ɵɵcontrol();
    i0.ɵɵadvance(3);
    i0.ɵɵrepeater(ctx_r1.items());
    i0.ɵɵadvance(4);
    i0.ɵɵtwoWayProperty("ngModel", ctx_r1.form.receipt_date);
    i0.ɵɵcontrol();
    i0.ɵɵadvance(4);
    i0.ɵɵtwoWayProperty("ngModel", ctx_r1.form.bale_number);
    i0.ɵɵcontrol();
    i0.ɵɵadvance(5);
    i0.ɵɵtwoWayProperty("ngModel", ctx_r1.form.quantity_received);
    i0.ɵɵcontrol();
    i0.ɵɵadvance(3);
    i0.ɵɵtwoWayProperty("ngModel", ctx_r1.form.lr_number);
    i0.ɵɵcontrol();
    i0.ɵɵadvance(3);
    i0.ɵɵtwoWayProperty("ngModel", ctx_r1.form.challan_number);
    i0.ɵɵcontrol();
    i0.ɵɵadvance(3);
    i0.ɵɵtwoWayProperty("ngModel", ctx_r1.form.challan_date);
    i0.ɵɵcontrol();
    i0.ɵɵadvance(3);
    i0.ɵɵtwoWayProperty("ngModel", ctx_r1.form.notes);
    i0.ɵɵcontrol();
    i0.ɵɵadvance();
    i0.ɵɵconditional(ctx_r1.error() ? 53 : -1);
    i0.ɵɵadvance(2);
    i0.ɵɵproperty("disabled", ctx_r1.saving());
    i0.ɵɵadvance(2);
    i0.ɵɵproperty("disabled", ctx_r1.saving());
    i0.ɵɵadvance();
    i0.ɵɵtextInterpolate(ctx_r1.saving() ? "Saving..." : "Record inward");
} }
function App_Conditional_1_Conditional_42_Conditional_14_Template(rf, ctx) { if (rf & 1) {
    i0.ɵɵelementStart(0, "div", 86);
    i0.ɵɵtext(1);
    i0.ɵɵelementEnd();
} if (rf & 2) {
    const ctx_r1 = i0.ɵɵnextContext(3);
    i0.ɵɵadvance();
    i0.ɵɵtextInterpolate(ctx_r1.error());
} }
function App_Conditional_1_Conditional_42_Template(rf, ctx) { if (rf & 1) {
    const _r18 = i0.ɵɵgetCurrentView();
    i0.ɵɵelementStart(0, "div", 67);
    i0.ɵɵlistener("click", function App_Conditional_1_Conditional_42_Template_div_click_0_listener() { i0.ɵɵrestoreView(_r18); const ctx_r1 = i0.ɵɵnextContext(2); return i0.ɵɵresetView(ctx_r1.closeChallanEditor()); });
    i0.ɵɵelementStart(1, "section", 89);
    i0.ɵɵlistener("click", function App_Conditional_1_Conditional_42_Template_section_click_1_listener($event) { return $event.stopPropagation(); });
    i0.ɵɵelementStart(2, "header")(3, "h2", 90);
    i0.ɵɵtext(4, "Edit challan details");
    i0.ɵɵelementEnd();
    i0.ɵɵelementStart(5, "button", 69);
    i0.ɵɵlistener("click", function App_Conditional_1_Conditional_42_Template_button_click_5_listener() { i0.ɵɵrestoreView(_r18); const ctx_r1 = i0.ɵɵnextContext(2); return i0.ɵɵresetView(ctx_r1.closeChallanEditor()); });
    i0.ɵɵtext(6, "\u00D7");
    i0.ɵɵelementEnd()();
    i0.ɵɵelementStart(7, "div", 70)(8, "label");
    i0.ɵɵtext(9, "Challan number *");
    i0.ɵɵelementStart(10, "input", 91);
    i0.ɵɵcontrolCreate();
    i0.ɵɵtwoWayListener("ngModelChange", function App_Conditional_1_Conditional_42_Template_input_ngModelChange_10_listener($event) { i0.ɵɵrestoreView(_r18); const ctx_r1 = i0.ɵɵnextContext(2); i0.ɵɵtwoWayBindingSet(ctx_r1.challanForm.challan_number, $event) || (ctx_r1.challanForm.challan_number = $event); return i0.ɵɵresetView($event); });
    i0.ɵɵelementEnd()();
    i0.ɵɵelementStart(11, "label");
    i0.ɵɵtext(12, "Challan date");
    i0.ɵɵelementStart(13, "input", 92);
    i0.ɵɵcontrolCreate();
    i0.ɵɵtwoWayListener("ngModelChange", function App_Conditional_1_Conditional_42_Template_input_ngModelChange_13_listener($event) { i0.ɵɵrestoreView(_r18); const ctx_r1 = i0.ɵɵnextContext(2); i0.ɵɵtwoWayBindingSet(ctx_r1.challanForm.challan_date, $event) || (ctx_r1.challanForm.challan_date = $event); return i0.ɵɵresetView($event); });
    i0.ɵɵelementEnd()()();
    i0.ɵɵconditionalCreate(14, App_Conditional_1_Conditional_42_Conditional_14_Template, 2, 1, "div", 86);
    i0.ɵɵelementStart(15, "footer")(16, "button", 87);
    i0.ɵɵlistener("click", function App_Conditional_1_Conditional_42_Template_button_click_16_listener() { i0.ɵɵrestoreView(_r18); const ctx_r1 = i0.ɵɵnextContext(2); return i0.ɵɵresetView(ctx_r1.closeChallanEditor()); });
    i0.ɵɵtext(17, "Cancel");
    i0.ɵɵelementEnd();
    i0.ɵɵelementStart(18, "button", 88);
    i0.ɵɵlistener("click", function App_Conditional_1_Conditional_42_Template_button_click_18_listener() { i0.ɵɵrestoreView(_r18); const ctx_r1 = i0.ɵɵnextContext(2); return i0.ɵɵresetView(ctx_r1.saveChallan()); });
    i0.ɵɵtext(19);
    i0.ɵɵelementEnd()()()();
} if (rf & 2) {
    const ctx_r1 = i0.ɵɵnextContext(2);
    i0.ɵɵadvance(5);
    i0.ɵɵproperty("disabled", ctx_r1.challanSaving());
    i0.ɵɵadvance(5);
    i0.ɵɵtwoWayProperty("ngModel", ctx_r1.challanForm.challan_number);
    i0.ɵɵcontrol();
    i0.ɵɵadvance(3);
    i0.ɵɵtwoWayProperty("ngModel", ctx_r1.challanForm.challan_date);
    i0.ɵɵcontrol();
    i0.ɵɵadvance();
    i0.ɵɵconditional(ctx_r1.error() ? 14 : -1);
    i0.ɵɵadvance(2);
    i0.ɵɵproperty("disabled", ctx_r1.challanSaving());
    i0.ɵɵadvance(2);
    i0.ɵɵproperty("disabled", ctx_r1.challanSaving());
    i0.ɵɵadvance();
    i0.ɵɵtextInterpolate(ctx_r1.challanSaving() ? "Saving..." : "Save challan");
} }
function App_Conditional_1_Template(rf, ctx) { if (rf & 1) {
    const _r3 = i0.ɵɵgetCurrentView();
    i0.ɵɵelementStart(0, "main", 10)(1, "header", 11)(2, "div")(3, "span", 12);
    i0.ɵɵtext(4, "S");
    i0.ɵɵelementEnd();
    i0.ɵɵelementStart(5, "div", 13)(6, "strong");
    i0.ɵɵtext(7, "Shree Setu");
    i0.ɵɵelementEnd();
    i0.ɵɵelementStart(8, "small");
    i0.ɵɵtext(9, "INWARD DESK");
    i0.ɵɵelementEnd()()();
    i0.ɵɵelementStart(10, "div", 14)(11, "span", 15);
    i0.ɵɵtext(12);
    i0.ɵɵelementEnd();
    i0.ɵɵelementStart(13, "span", 16);
    i0.ɵɵtext(14);
    i0.ɵɵelementEnd();
    i0.ɵɵelementStart(15, "button", 17);
    i0.ɵɵlistener("click", function App_Conditional_1_Template_button_click_15_listener() { i0.ɵɵrestoreView(_r3); const ctx_r1 = i0.ɵɵnextContext(); return i0.ɵɵresetView(ctx_r1.logout()); });
    i0.ɵɵtext(16, "Sign out");
    i0.ɵɵelementEnd()()();
    i0.ɵɵelementStart(17, "div", 18)(18, "aside", 19)(19, "p", 20);
    i0.ɵɵtext(20, "WORKSPACE");
    i0.ɵɵelementEnd();
    i0.ɵɵelementStart(21, "nav", 21);
    i0.ɵɵrepeaterCreate(22, App_Conditional_1_For_23_Template, 9, 9, "button", 22, _forTrack0);
    i0.ɵɵelementEnd();
    i0.ɵɵelementStart(24, "div", 23)(25, "span", 24);
    i0.ɵɵtext(26);
    i0.ɵɵelementEnd();
    i0.ɵɵelementStart(27, "span")(28, "strong");
    i0.ɵɵtext(29);
    i0.ɵɵelementEnd();
    i0.ɵɵelementStart(30, "small");
    i0.ɵɵtext(31);
    i0.ɵɵelementEnd()()()();
    i0.ɵɵelementStart(32, "section", 25);
    i0.ɵɵconditionalCreate(33, App_Conditional_1_Conditional_33_Template, 2, 0, "p", 3);
    i0.ɵɵconditionalCreate(34, App_Conditional_1_Conditional_34_Template, 2, 1, "div", 4);
    i0.ɵɵconditionalCreate(35, App_Conditional_1_Conditional_35_Template, 2, 1, "div", 26);
    i0.ɵɵconditionalCreate(36, App_Conditional_1_Conditional_36_Template, 63, 12)(37, App_Conditional_1_Conditional_37_Template, 10, 0, "section", 27)(38, App_Conditional_1_Conditional_38_Template, 9, 7)(39, App_Conditional_1_Conditional_39_Template, 9, 7);
    i0.ɵɵconditionalCreate(40, App_Conditional_1_Conditional_40_Template, 26, 2);
    i0.ɵɵelementEnd()()();
    i0.ɵɵconditionalCreate(41, App_Conditional_1_Conditional_41_Template, 59, 15, "div", 28);
    i0.ɵɵconditionalCreate(42, App_Conditional_1_Conditional_42_Template, 20, 7, "div", 28);
} if (rf & 2) {
    const ctx_r1 = i0.ɵɵnextContext();
    i0.ɵɵadvance(12);
    i0.ɵɵtextInterpolate(ctx_r1.organisation);
    i0.ɵɵadvance(2);
    i0.ɵɵtextInterpolate(ctx_r1.initials(ctx_r1.user()?.display_name ?? "User"));
    i0.ɵɵadvance(8);
    i0.ɵɵrepeater(ctx_r1.navItems);
    i0.ɵɵadvance(4);
    i0.ɵɵtextInterpolate(ctx_r1.initials(ctx_r1.user()?.display_name ?? "User"));
    i0.ɵɵadvance(3);
    i0.ɵɵtextInterpolate(ctx_r1.user()?.display_name ?? "User");
    i0.ɵɵadvance(2);
    i0.ɵɵtextInterpolate(ctx_r1.user()?.role ?? "user");
    i0.ɵɵadvance(2);
    i0.ɵɵconditional(ctx_r1.loading() ? 33 : -1);
    i0.ɵɵadvance();
    i0.ɵɵconditional(ctx_r1.error() ? 34 : -1);
    i0.ɵɵadvance();
    i0.ɵɵconditional(ctx_r1.success() ? 35 : -1);
    i0.ɵɵadvance();
    i0.ɵɵconditional(ctx_r1.activePage() === "home" ? 36 : ctx_r1.activePage() === "inward" ? 37 : ctx_r1.activePage() === "parties" ? 38 : 39);
    i0.ɵɵadvance(4);
    i0.ɵɵconditional(ctx_r1.activePage() !== "parties" && ctx_r1.activePage() !== "factories" ? 40 : -1);
    i0.ɵɵadvance();
    i0.ɵɵconditional(ctx_r1.modal() ? 41 : -1);
    i0.ɵɵadvance();
    i0.ɵɵconditional(ctx_r1.editingReceiptId() ? 42 : -1);
} }
export class App {
    api = inject(ApiService);
    activePage = signal('home', /* @ts-ignore */
    ...(ngDevMode ? [{ debugName: "activePage" }] : /* istanbul ignore next */ []));
    token = signal(localStorage.getItem('shree_setu_token'), /* @ts-ignore */
    ...(ngDevMode ? [{ debugName: "token" }] : /* istanbul ignore next */ []));
    user = signal(this.readStoredUser(), /* @ts-ignore */
    ...(ngDevMode ? [{ debugName: "user" }] : /* istanbul ignore next */ []));
    loading = signal(false, /* @ts-ignore */
    ...(ngDevMode ? [{ debugName: "loading" }] : /* istanbul ignore next */ []));
    saving = signal(false, /* @ts-ignore */
    ...(ngDevMode ? [{ debugName: "saving" }] : /* istanbul ignore next */ []));
    error = signal('', /* @ts-ignore */
    ...(ngDevMode ? [{ debugName: "error" }] : /* istanbul ignore next */ []));
    success = signal('', /* @ts-ignore */
    ...(ngDevMode ? [{ debugName: "success" }] : /* istanbul ignore next */ []));
    modal = signal(false, /* @ts-ignore */
    ...(ngDevMode ? [{ debugName: "modal" }] : /* istanbul ignore next */ []));
    search = signal('', /* @ts-ignore */
    ...(ngDevMode ? [{ debugName: "search" }] : /* istanbul ignore next */ []));
    partySaving = signal(false, /* @ts-ignore */
    ...(ngDevMode ? [{ debugName: "partySaving" }] : /* istanbul ignore next */ []));
    editingPartyId = signal(null, /* @ts-ignore */
    ...(ngDevMode ? [{ debugName: "editingPartyId" }] : /* istanbul ignore next */ []));
    factorySaving = signal(false, /* @ts-ignore */
    ...(ngDevMode ? [{ debugName: "factorySaving" }] : /* istanbul ignore next */ []));
    editingFactoryId = signal(null, /* @ts-ignore */
    ...(ngDevMode ? [{ debugName: "editingFactoryId" }] : /* istanbul ignore next */ []));
    editingReceiptId = signal(null, /* @ts-ignore */
    ...(ngDevMode ? [{ debugName: "editingReceiptId" }] : /* istanbul ignore next */ []));
    challanSaving = signal(false, /* @ts-ignore */
    ...(ngDevMode ? [{ debugName: "challanSaving" }] : /* istanbul ignore next */ []));
    organisation = localStorage.getItem('shree_setu_org') ?? '';
    loginEmail = '';
    loginPassword = '';
    loginBusy = false;
    partyForm = { name: '', phone: '', address: '', gst_number: '' };
    factoryForm = { name: '', address: '' };
    challanForm = { challan_number: '', challan_date: '' };
    partyFields = [
        { key: 'name', label: 'Business name *', type: 'text', required: true, maxLength: 200, placeholder: 'Party name' },
        { key: 'phone', label: 'Contact number', type: 'tel', maxLength: 40, placeholder: 'Phone' },
        { key: 'address', label: 'Address', type: 'textarea', placeholder: 'Business address' },
        { key: 'gst_number', label: 'GSTIN', type: 'text', maxLength: 15, placeholder: 'GST registration number', optionalLabel: 'Optional' },
    ];
    factoryFields = [
        { key: 'name', label: 'Factory name *', type: 'text', required: true, maxLength: 160, placeholder: 'Factory name' },
        { key: 'address', label: 'Address', type: 'textarea', placeholder: 'Factory address' },
    ];
    parties = signal([], /* @ts-ignore */
    ...(ngDevMode ? [{ debugName: "parties" }] : /* istanbul ignore next */ []));
    factories = signal([], /* @ts-ignore */
    ...(ngDevMode ? [{ debugName: "factories" }] : /* istanbul ignore next */ []));
    items = signal([], /* @ts-ignore */
    ...(ngDevMode ? [{ debugName: "items" }] : /* istanbul ignore next */ []));
    receipts = signal([], /* @ts-ignore */
    ...(ngDevMode ? [{ debugName: "receipts" }] : /* istanbul ignore next */ []));
    form = {
        party_id: '',
        factory_id: '',
        item_id: '',
        receipt_date: new Date().toISOString().slice(0, 10),
        lr_number: '',
        bale_number: '',
        quantity_received: 1,
        challan_number: '',
        challan_date: '',
        notes: '',
    };
    filteredReceipts = computed(() => {
        const query = this.search().trim().toLowerCase();
        return this.receipts().filter(receipt => `${receipt.receipt_number} ${this.partyName(receipt.party_id)} ${receipt.lr_number}`
            .toLowerCase()
            .includes(query));
    }, /* @ts-ignore */
    ...(ngDevMode ? [{ debugName: "filteredReceipts" }] : /* istanbul ignore next */ []));
    partyPanelEntries = computed(() => this.parties().map(party => ({
        id: party.id,
        name: party.name,
        details: [party.phone, party.gst_number ? `GSTIN ${party.gst_number}` : null]
            .filter((detail) => Boolean(detail))
            .join(' · '),
    })), /* @ts-ignore */
    ...(ngDevMode ? [{ debugName: "partyPanelEntries" }] : /* istanbul ignore next */ []));
    factoryPanelEntries = computed(() => this.factories().map(factory => ({
        id: factory.id,
        name: factory.name,
        details: factory.address ?? '',
    })), /* @ts-ignore */
    ...(ngDevMode ? [{ debugName: "factoryPanelEntries" }] : /* istanbul ignore next */ []));
    totalReceipts = computed(() => this.receipts().length, /* @ts-ignore */
    ...(ngDevMode ? [{ debugName: "totalReceipts" }] : /* istanbul ignore next */ []));
    totalPieces = computed(() => this.receipts().reduce((total, receipt) => total + this.receiptPieces(receipt), 0), /* @ts-ignore */
    ...(ngDevMode ? [{ debugName: "totalPieces" }] : /* istanbul ignore next */ []));
    pendingChallans = computed(() => this.receipts().filter(receipt => !receipt.challan_number).length, /* @ts-ignore */
    ...(ngDevMode ? [{ debugName: "pendingChallans" }] : /* istanbul ignore next */ []));
    todayReceipts = computed(() => {
        const now = new Date();
        const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
        return this.receipts().filter(receipt => receipt.receipt_date === today).length;
    }, /* @ts-ignore */
    ...(ngDevMode ? [{ debugName: "todayReceipts" }] : /* istanbul ignore next */ []));
    navItems = [
        { id: 'home', label: 'Home' },
        { id: 'inward', label: 'Inward Parcel' },
        { id: 'parties', label: 'Parties' },
        { id: 'factories', label: 'Factories' },
    ];
    constructor() {
        if (this.token())
            this.loadData();
    }
    readStoredUser() {
        try {
            return JSON.parse(localStorage.getItem('shree_setu_user') ?? 'null');
        }
        catch {
            return null;
        }
    }
    login() {
        if (!this.organisation || !this.loginEmail || !this.loginPassword) {
            this.error.set('Enter your organisation, email, and password.');
            return;
        }
        this.loginBusy = true;
        this.error.set('');
        this.api.login(this.organisation.trim().toLowerCase(), this.loginEmail, this.loginPassword).subscribe({
            next: response => {
                localStorage.setItem('shree_setu_token', response.access_token);
                localStorage.setItem('shree_setu_user', JSON.stringify(response.user));
                localStorage.setItem('shree_setu_org', this.organisation.trim().toLowerCase());
                this.token.set(response.access_token);
                this.user.set(response.user);
                this.loginBusy = false;
                this.loadData();
            },
            error: error => {
                this.loginBusy = false;
                this.error.set(error?.error?.detail ?? 'Login failed.');
            },
        });
    }
    logout() {
        localStorage.removeItem('shree_setu_token');
        localStorage.removeItem('shree_setu_user');
        this.token.set(null);
        this.user.set(null);
    }
    loadData() {
        this.loading.set(true);
        forkJoin({
            parties: this.api.get('/parties'),
            factories: this.api.get('/factories'),
            items: this.api.get('/items'),
            receipts: this.api.get('/receipts'),
        }).subscribe({
            next: data => {
                this.parties.set(data.parties);
                this.factories.set(data.factories);
                this.items.set(data.items);
                this.receipts.set(data.receipts);
                this.loading.set(false);
            },
            error: error => {
                this.loading.set(false);
                if (error?.status === 401)
                    this.logout();
                else
                    this.error.set('Could not load inward data.');
            },
        });
    }
    openModal() {
        this.error.set('');
        this.form = {
            party_id: '',
            factory_id: '',
            item_id: this.items().find(item => item.name.toLowerCase() === 'saree')?.id ?? '',
            receipt_date: new Date().toISOString().slice(0, 10),
            lr_number: '',
            bale_number: '',
            quantity_received: 1,
            challan_number: '',
            challan_date: '',
            notes: '',
        };
        this.modal.set(true);
    }
    closeModal() {
        if (!this.saving())
            this.modal.set(false);
    }
    selectPage(page) {
        this.activePage.set(page);
        this.search.set('');
        this.error.set('');
        this.success.set('');
    }
    saveParty() {
        const name = this.partyForm.name.trim();
        if (this.partySaving() || !name)
            return;
        const partyId = this.editingPartyId();
        const payload = {
            name,
            phone: this.partyForm.phone.trim() || null,
            address: this.partyForm.address.trim() || null,
            gst_number: this.partyForm.gst_number.trim().toUpperCase() || null,
        };
        this.partySaving.set(true);
        this.error.set('');
        this.success.set('');
        const saveRequest = partyId
            ? this.api.patch(`/parties/${partyId}`, payload)
            : this.api.post('/parties', payload);
        saveRequest.subscribe({
            next: party => {
                this.parties.update(parties => {
                    const updated = partyId
                        ? parties.map(existing => existing.id === party.id ? party : existing)
                        : [...parties, party];
                    return updated.sort((a, b) => a.name.localeCompare(b.name));
                });
                this.resetPartyForm();
                this.partySaving.set(false);
                this.success.set(`Party ${partyId ? 'updated' : 'added'}: ${party.name}`);
            },
            error: error => {
                this.partySaving.set(false);
                this.error.set(error?.error?.detail ?? `Could not ${partyId ? 'update' : 'add'} party`);
            },
        });
    }
    editParty(partyId) {
        if (this.user()?.role !== 'admin' || this.partySaving())
            return;
        const party = this.parties().find(candidate => candidate.id === partyId);
        if (!party)
            return;
        this.partyForm = {
            name: party.name,
            phone: party.phone ?? '',
            address: party.address ?? '',
            gst_number: party.gst_number ?? '',
        };
        this.editingPartyId.set(party.id);
        this.error.set('');
        this.success.set('');
    }
    cancelPartyEdit() {
        if (this.partySaving())
            return;
        this.resetPartyForm();
    }
    resetPartyForm() {
        this.partyForm = { name: '', phone: '', address: '', gst_number: '' };
        this.editingPartyId.set(null);
    }
    saveFactory() {
        const name = this.factoryForm.name.trim();
        if (this.factorySaving() || !name)
            return;
        const factoryId = this.editingFactoryId();
        const payload = {
            name,
            address: this.factoryForm.address.trim() || null,
        };
        this.factorySaving.set(true);
        this.error.set('');
        this.success.set('');
        const saveRequest = factoryId
            ? this.api.patch(`/factories/${factoryId}`, payload)
            : this.api.post('/factories', payload);
        saveRequest.subscribe({
            next: factory => {
                this.factories.update(factories => {
                    const updated = factoryId
                        ? factories.map(existing => existing.id === factory.id ? factory : existing)
                        : [...factories, factory];
                    return updated.sort((a, b) => a.name.localeCompare(b.name));
                });
                this.resetFactoryForm();
                this.factorySaving.set(false);
                this.success.set(`Factory ${factoryId ? 'updated' : 'added'}: ${factory.name}`);
            },
            error: error => {
                this.factorySaving.set(false);
                this.error.set(error?.error?.detail ?? `Could not ${factoryId ? 'update' : 'add'} factory`);
            },
        });
    }
    editFactory(factoryId) {
        if (this.user()?.role !== 'admin' || this.factorySaving())
            return;
        const factory = this.factories().find(candidate => candidate.id === factoryId);
        if (!factory)
            return;
        this.factoryForm = { name: factory.name, address: factory.address ?? '' };
        this.editingFactoryId.set(factory.id);
        this.error.set('');
        this.success.set('');
    }
    cancelFactoryEdit() {
        if (this.factorySaving())
            return;
        this.resetFactoryForm();
    }
    resetFactoryForm() {
        this.factoryForm = { name: '', address: '' };
        this.editingFactoryId.set(null);
    }
    openChallanEditor(receipt) {
        this.error.set('');
        this.success.set('');
        this.challanForm = {
            challan_number: receipt.challan_number ?? '',
            challan_date: receipt.challan_date ?? '',
        };
        this.editingReceiptId.set(receipt.id);
    }
    closeChallanEditor() {
        if (this.challanSaving())
            return;
        this.editingReceiptId.set(null);
    }
    saveChallan() {
        const receiptId = this.editingReceiptId();
        const challanNumber = this.challanForm.challan_number.trim();
        if (this.challanSaving() || !receiptId)
            return;
        if (!challanNumber) {
            this.error.set('Enter a challan number.');
            return;
        }
        this.challanSaving.set(true);
        this.error.set('');
        this.success.set('');
        this.api.patch(`/receipts/${receiptId}/challan`, {
            challan_number: challanNumber,
            challan_date: this.challanForm.challan_date || null,
        }).subscribe({
            next: updatedReceipt => {
                this.receipts.update(receipts => receipts.map(receipt => receipt.id === updatedReceipt.id ? updatedReceipt : receipt));
                this.editingReceiptId.set(null);
                this.challanSaving.set(false);
                this.success.set(`Challan saved: ${updatedReceipt.receipt_number}`);
            },
            error: error => {
                this.challanSaving.set(false);
                this.error.set(error?.error?.detail ?? 'Could not save challan details');
            },
        });
    }
    saveReceipt() {
        if (this.saving() ||
            !this.form.party_id ||
            !this.form.factory_id ||
            !this.form.item_id ||
            !this.form.lr_number.trim() ||
            !this.form.bale_number.trim() ||
            !this.form.receipt_date ||
            !Number.isInteger(Number(this.form.quantity_received)) ||
            Number(this.form.quantity_received) < 1) {
            this.error.set('Complete the party, factory, item, LR, bale, quantity, and date fields.');
            return;
        }
        if (this.form.challan_date && !this.form.challan_number.trim()) {
            this.error.set('Enter a challan number before adding its date.');
            return;
        }
        this.saving.set(true);
        this.error.set('');
        this.api.post('/receipts', {
            party_id: this.form.party_id,
            factory_id: this.form.factory_id,
            receipt_date: this.form.receipt_date,
            lr_number: this.form.lr_number.trim(),
            challan_number: this.form.challan_number.trim() || null,
            challan_date: this.form.challan_date || null,
            notes: this.form.notes.trim() || null,
            lines: [{
                    item_id: this.form.item_id,
                    bale_number: this.form.bale_number.trim(),
                    quantity_received: Number(this.form.quantity_received),
                }],
        }).subscribe({
            next: receipt => {
                this.receipts.update(items => [receipt, ...items]);
                this.success.set(`Inward recorded: ${receipt.receipt_number}`);
                this.saving.set(false);
                this.modal.set(false);
            },
            error: error => {
                this.saving.set(false);
                this.error.set(error?.error?.detail ?? 'Could not record inward');
            },
        });
    }
    partyName(id) {
        return this.parties().find(party => party.id === id)?.name ?? '';
    }
    itemName(id) {
        return this.items().find(item => item.id === id)?.name ?? '';
    }
    receiptPieces(receipt) {
        return receipt.lines.reduce((sum, line) => sum + line.quantity_received, 0);
    }
    initials(name) {
        return name.split(/\s+/).slice(0, 2).map(part => part[0]).join('').toUpperCase();
    }
    static ɵfac = function App_Factory(__ngFactoryType__) { return new (__ngFactoryType__ || App)(); };
    static ɵcmp = /*@__PURE__*/ i0.ɵɵdefineComponent({ type: App, selectors: [["app-root"]], decls: 2, vars: 1, consts: [[1, "login-shell"], [1, "login-card"], [1, "brand"], [1, "muted"], [1, "error-banner"], [3, "ngSubmit"], ["name", "organisation", "autocomplete", "organization", 3, "ngModelChange", "ngModel"], ["type", "email", "name", "email", "autocomplete", "email", 3, "ngModelChange", "ngModel"], ["type", "password", "name", "password", "autocomplete", "current-password", 3, "ngModelChange", "ngModel"], ["type", "submit", 3, "disabled"], [1, "app-shell"], [1, "topbar"], [1, "brand-mark"], [1, "brand-copy"], [1, "topbar-account"], [1, "organisation-chip"], [1, "topbar-avatar"], ["type", "button", 1, "logout", 3, "click"], [1, "workspace-layout"], [1, "navigation-sidebar"], [1, "sidebar-caption"], ["aria-label", "Main navigation"], ["type", "button", 1, "sidebar-link", 3, "sidebar-link--active"], [1, "sidebar-user"], [1, "user-avatar"], [1, "content"], [1, "success-banner"], [1, "page-heading"], [1, "backdrop"], ["type", "button", 1, "sidebar-link", 3, "click"], ["viewBox", "0 0 24 24", "aria-hidden", "true", 1, "sidebar-icon"], ["d", "m3 10 9-7 9 7M5 9v12h14V9M9 21v-7h6v7"], [1, "sidebar-count"], ["d", "M4 5h16l2 11v3H2v-3L4 5Z"], ["d", "M2 16h5l2 3h6l2-3h5"], ["cx", "9", "cy", "8", "r", "3"], ["d", "M3 20a6 6 0 0 1 12 0M16 5a3 3 0 0 1 0 6M17 14a5 5 0 0 1 4 5"], ["d", "M3 21V8l6 3V8l6 3V4h6v17Z"], ["d", "M7 16h2m3 0h2m3 0h2"], [1, "intro-copy"], ["type", "button", 1, "primary", 3, "click"], ["aria-label", "Inward statistics", 1, "stats-grid"], [1, "stat-card"], [1, "stat-icon", "stat-icon--red"], ["viewBox", "0 0 24 24", "aria-hidden", "true"], ["d", "M5 4h14v16H5z"], ["d", "M8 8h8M8 12h8M8 16h5"], [1, "stat-icon", "stat-icon--blue"], ["x", "4", "y", "5", "width", "16", "height", "16", "rx", "2"], ["d", "M8 3v4M16 3v4M4 10h16M8 14h3"], [1, "stat-icon", "stat-icon--green"], ["d", "m12 3 8 4.5-8 4.5-8-4.5L12 3Z"], ["d", "M4 7.5V16l8 5 8-5V7.5M12 12v9"], [1, "stat-icon", "stat-icon--amber"], ["d", "M6 3h8l4 4v14H6z"], ["d", "M14 3v5h5M12 11v4M12 18h.01"], ["title", "Parties", "listLabel", "Saved parties", "emptyLabel", "No parties yet.", 3, "save", "edit", "cancel", "fields", "entries", "model", "saving", "canEdit", "editing", "submitLabel"], ["title", "Factories", "listLabel", "Saved factories", "emptyLabel", "No factories yet.", 3, "save", "edit", "cancel", "fields", "entries", "model", "saving", "canEdit", "editing", "submitLabel"], [1, "section-heading"], [1, "toolbar"], [1, "table-wrap"], ["type", "button", 1, "text-link", 3, "click"], ["aria-hidden", "true"], ["type", "search", "placeholder", "Search receipt or party", 3, "input", "value"], [1, "challan-pill"], [1, "challan-date"], ["colspan", "8", 1, "empty"], [1, "backdrop", 3, "click"], ["role", "dialog", "aria-modal", "true", 1, "modal", 3, "click"], ["type", "button", 1, "close", 3, "click", "disabled"], [1, "form-grid"], ["name", "party", 3, "ngModelChange", "ngModel"], ["value", ""], [3, "value"], ["name", "factory", 3, "ngModelChange", "ngModel"], ["name", "item", 3, "ngModelChange", "ngModel"], ["type", "date", "name", "receiptDate", 3, "ngModelChange", "ngModel"], [1, "bale-quantity-row"], ["name", "baleNumber", 3, "ngModelChange", "ngModel"], ["aria-hidden", "true", 1, "quantity-multiplier"], ["type", "number", "min", "1", "name", "quantity", 3, "ngModelChange", "ngModel"], ["name", "lrNumber", 3, "ngModelChange", "ngModel"], ["name", "challanNumber", 3, "ngModelChange", "ngModel"], ["type", "date", "name", "challanDate", 3, "ngModelChange", "ngModel"], [1, "full"], ["name", "notes", "rows", "3", 3, "ngModelChange", "ngModel"], [1, "error-banner", "modal-error"], ["type", "button", 1, "secondary", 3, "click", "disabled"], ["type", "button", 1, "primary", 3, "click", "disabled"], ["role", "dialog", "aria-modal", "true", "aria-labelledby", "challan-modal-title", 1, "modal", "challan-modal", 3, "click"], ["id", "challan-modal-title"], ["name", "editChallanNumber", "maxlength", "100", 3, "ngModelChange", "ngModel"], ["type", "date", "name", "editChallanDate", 3, "ngModelChange", "ngModel"]], template: function App_Template(rf, ctx) { if (rf & 1) {
            i0.ɵɵconditionalCreate(0, App_Conditional_0_Template, 21, 6, "main", 0)(1, App_Conditional_1_Template, 43, 12);
        } if (rf & 2) {
            i0.ɵɵconditional(!ctx.token() ? 0 : 1);
        } }, dependencies: [CommonModule, FormsModule, i1.ɵNgNoValidate, i1.NgSelectOption, i1.ɵNgSelectMultipleOption, i1.DefaultValueAccessor, i1.NumberValueAccessor, i1.SelectControlValueAccessor, i1.NgControlStatus, i1.NgControlStatusGroup, i1.MaxLengthValidator, i1.MinValidator, i1.NgModel, i1.NgForm, MasterDataPanelComponent, i2.DecimalPipe, i2.DatePipe], encapsulation: 2 });
}
(() => { (typeof ngDevMode === "undefined" || ngDevMode) && i0.ɵsetClassMetadata(App, [{
        type: Component,
        args: [{ imports: [CommonModule, FormsModule, MasterDataPanelComponent], selector: 'app-root', template: "@if (!token()) {\n  <main class=\"login-shell\">\n    <section class=\"login-card\">\n      <p class=\"brand\">SHREE SETU</p>\n      <h1>Sign in</h1>\n      <p class=\"muted\">Record and review inward receipts.</p>\n      @if (error()) { <div class=\"error-banner\">{{ error() }}</div> }\n      <form (ngSubmit)=\"login()\">\n        <label>Organisation<input [(ngModel)]=\"organisation\" name=\"organisation\" autocomplete=\"organization\"></label>\n        <label>Email<input type=\"email\" [(ngModel)]=\"loginEmail\" name=\"email\" autocomplete=\"email\"></label>\n        <label>Password<input type=\"password\" [(ngModel)]=\"loginPassword\" name=\"password\" autocomplete=\"current-password\"></label>\n        <button type=\"submit\" [disabled]=\"loginBusy\">{{ loginBusy ? 'Signing in...' : 'Sign in' }}</button>\n      </form>\n    </section>\n  </main>\n} @else {\n  <main class=\"app-shell\">\n    <header class=\"topbar\">\n      <div>\n        <span class=\"brand-mark\">S</span>\n        <div class=\"brand-copy\"><strong>Shree Setu</strong><small>INWARD DESK</small></div>\n      </div>\n      <div class=\"topbar-account\">\n        <span class=\"organisation-chip\">{{ organisation }}</span>\n        <span class=\"topbar-avatar\">{{ initials(user()?.display_name ?? 'User') }}</span>\n        <button type=\"button\" class=\"logout\" (click)=\"logout()\">Sign out</button>\n      </div>\n    </header>\n\n    <div class=\"workspace-layout\">\n      <aside class=\"navigation-sidebar\">\n        <p class=\"sidebar-caption\">WORKSPACE</p>\n        <nav aria-label=\"Main navigation\">\n          @for (item of navItems; track item.id) {\n            <button type=\"button\" class=\"sidebar-link\"\n              [class.sidebar-link--active]=\"activePage() === item.id\"\n              [attr.aria-current]=\"activePage() === item.id ? 'page' : null\"\n              (click)=\"selectPage(item.id)\">\n              <svg class=\"sidebar-icon\" viewBox=\"0 0 24 24\" aria-hidden=\"true\">\n                @if (item.id === 'home') { <path d=\"m3 10 9-7 9 7M5 9v12h14V9M9 21v-7h6v7\"/> }\n                @if (item.id === 'inward') { <path d=\"M4 5h16l2 11v3H2v-3L4 5Z\"/><path d=\"M2 16h5l2 3h6l2-3h5\"/> }\n                @if (item.id === 'parties') { <circle cx=\"9\" cy=\"8\" r=\"3\"/><path d=\"M3 20a6 6 0 0 1 12 0M16 5a3 3 0 0 1 0 6M17 14a5 5 0 0 1 4 5\"/> }\n                @if (item.id === 'factories') { <path d=\"M3 21V8l6 3V8l6 3V4h6v17Z\"/><path d=\"M7 16h2m3 0h2m3 0h2\"/> }\n              </svg>\n              <span>{{ item.label }}</span>\n              @if (item.id === 'inward' && pendingChallans() > 0) {\n                <span class=\"sidebar-count\">{{ pendingChallans() }}</span>\n              }\n            </button>\n          }\n        </nav>\n        <div class=\"sidebar-user\">\n          <span class=\"user-avatar\">{{ initials(user()?.display_name ?? 'User') }}</span>\n          <span><strong>{{ user()?.display_name ?? 'User' }}</strong><small>{{ user()?.role ?? 'user' }}</small></span>\n        </div>\n      </aside>\n\n      <section class=\"content\">\n        @if (loading()) { <p class=\"muted\">Loading...</p> }\n        @if (error()) { <div class=\"error-banner\">{{ error() }}</div> }\n        @if (success()) { <div class=\"success-banner\">{{ success() }}</div> }\n\n        @if (activePage() === 'home') {\n          <section class=\"page-heading\">\n            <div><p>OVERVIEW</p><h1>Inward dashboard</h1><span class=\"intro-copy\">A quick view of goods received and records needing follow-up.</span></div>\n            <button type=\"button\" class=\"primary\" (click)=\"openModal()\">+ Record inward</button>\n          </section>\n\n          <section class=\"stats-grid\" aria-label=\"Inward statistics\">\n            <article class=\"stat-card\">\n              <span class=\"stat-icon stat-icon--red\"><svg viewBox=\"0 0 24 24\" aria-hidden=\"true\"><path d=\"M5 4h14v16H5z\"/><path d=\"M8 8h8M8 12h8M8 16h5\"/></svg></span>\n              <div><small>Total receipts</small><strong>{{ totalReceipts() | number }}</strong><span>records in the workspace</span></div>\n            </article>\n            <article class=\"stat-card\">\n              <span class=\"stat-icon stat-icon--blue\"><svg viewBox=\"0 0 24 24\" aria-hidden=\"true\"><rect x=\"4\" y=\"5\" width=\"16\" height=\"16\" rx=\"2\"/><path d=\"M8 3v4M16 3v4M4 10h16M8 14h3\"/></svg></span>\n              <div><small>Received today</small><strong>{{ todayReceipts() | number }}</strong><span>receipts dated today</span></div>\n            </article>\n            <article class=\"stat-card\">\n              <span class=\"stat-icon stat-icon--green\"><svg viewBox=\"0 0 24 24\" aria-hidden=\"true\"><path d=\"m12 3 8 4.5-8 4.5-8-4.5L12 3Z\"/><path d=\"M4 7.5V16l8 5 8-5V7.5M12 12v9\"/></svg></span>\n              <div><small>Pieces received</small><strong>{{ totalPieces() | number }}</strong><span>across all receipt bales</span></div>\n            </article>\n            <article class=\"stat-card\">\n              <span class=\"stat-icon stat-icon--amber\"><svg viewBox=\"0 0 24 24\" aria-hidden=\"true\"><path d=\"M6 3h8l4 4v14H6z\"/><path d=\"M14 3v5h5M12 11v4M12 18h.01\"/></svg></span>\n              <div><small>Challan follow-up</small><strong>{{ pendingChallans() | number }}</strong><span>receipts without a challan number</span></div>\n            </article>\n          </section>\n        } @else if (activePage() === 'inward') {\n          <section class=\"page-heading\">\n            <div><p>RECEIVING DESK</p><h1>Inward receipts</h1><span class=\"intro-copy\">Browse all recorded inward entries.</span></div>\n            <button type=\"button\" class=\"primary\" (click)=\"openModal()\">+ Record inward</button>\n          </section>\n        } @else if (activePage() === 'parties') {\n          <section class=\"page-heading\">\n            <div><p>BUSINESS DIRECTORY</p><h1>Parties</h1><span class=\"intro-copy\">Manage party details used on inward receipts.</span></div>\n          </section>\n          <app-master-data-panel\n            title=\"Parties\"\n            [fields]=\"partyFields\"\n            [entries]=\"partyPanelEntries()\"\n            [model]=\"partyForm\"\n            [saving]=\"partySaving()\"\n            [canEdit]=\"user()?.role === 'admin'\"\n            [editing]=\"editingPartyId() !== null\"\n            [submitLabel]=\"editingPartyId() ? 'Update party' : 'Add party'\"\n            listLabel=\"Saved parties\"\n            emptyLabel=\"No parties yet.\"\n            (save)=\"saveParty()\"\n            (edit)=\"editParty($event.id)\"\n            (cancel)=\"cancelPartyEdit()\">\n          </app-master-data-panel>\n        } @else {\n          <section class=\"page-heading\">\n            <div><p>WORKSPACE DIRECTORY</p><h1>Factories</h1><span class=\"intro-copy\">Manage receiving locations and their addresses.</span></div>\n          </section>\n          <app-master-data-panel\n            title=\"Factories\"\n            [fields]=\"factoryFields\"\n            [entries]=\"factoryPanelEntries()\"\n            [model]=\"factoryForm\"\n            [saving]=\"factorySaving()\"\n            [canEdit]=\"user()?.role === 'admin'\"\n            [editing]=\"editingFactoryId() !== null\"\n            [submitLabel]=\"editingFactoryId() ? 'Update factory' : 'Add factory'\"\n            listLabel=\"Saved factories\"\n            emptyLabel=\"No factories yet.\"\n            (save)=\"saveFactory()\"\n            (edit)=\"editFactory($event.id)\"\n            (cancel)=\"cancelFactoryEdit()\">\n          </app-master-data-panel>\n        }\n\n        @if (activePage() !== 'parties' && activePage() !== 'factories') {\n          @if (activePage() === 'home') {\n            <div class=\"section-heading\">\n              <div><p>RECEIVING DESK</p><h2>Recent inward receipts</h2></div>\n              <button type=\"button\" class=\"text-link\" (click)=\"selectPage('inward')\">View all receipts <span aria-hidden=\"true\">\u2192</span></button>\n            </div>\n          } @else {\n            <div class=\"toolbar\">\n              <input type=\"search\" [value]=\"search()\" (input)=\"search.set($any($event.target).value)\" placeholder=\"Search receipt or party\">\n              <span>{{ filteredReceipts().length }} records</span>\n            </div>\n          }\n\n          <div class=\"table-wrap\">\n            <table>\n              <thead>\n                <tr><th>Receipt</th><th>Party</th><th>Date</th><th>LR</th><th>Bales</th><th>Pieces</th><th>Challan</th><th>Actions</th></tr>\n              </thead>\n              <tbody>\n                @for (receipt of activePage() === 'home' ? filteredReceipts().slice(0, 6) : filteredReceipts(); track receipt.id) {\n                  <tr>\n                    <td><strong>{{ receipt.receipt_number }}</strong></td>\n                    <td>{{ partyName(receipt.party_id) }}</td>\n                    <td>{{ receipt.receipt_date }}</td>\n                    <td>{{ receipt.lr_number }}</td>\n                    <td>{{ receipt.lines.length }}</td>\n                    <td>{{ receiptPieces(receipt) }}</td>\n                    <td>\n                      <span class=\"challan-pill\" [class.challan-pill--pending]=\"!receipt.challan_number\">{{ receipt.challan_number || 'Pending' }}</span>\n                      @if (receipt.challan_date) { <small class=\"challan-date\">{{ receipt.challan_date | date:'mediumDate' }}</small> }\n                    </td>\n                    <td><button type=\"button\" class=\"text-link\" (click)=\"openChallanEditor(receipt)\">{{ receipt.challan_number ? 'Edit' : 'Add challan' }}</button></td>\n                  </tr>\n                } @empty {\n                  <tr><td colspan=\"8\" class=\"empty\">No inward receipts recorded.</td></tr>\n                }\n              </tbody>\n            </table>\n          </div>\n        }\n      </section>\n    </div>\n  </main>\n\n  @if (modal()) {\n    <div class=\"backdrop\" (click)=\"closeModal()\">\n      <section class=\"modal\" role=\"dialog\" aria-modal=\"true\" (click)=\"$event.stopPropagation()\">\n        <header>\n          <h2>Record inward</h2>\n          <button type=\"button\" class=\"close\" (click)=\"closeModal()\" [disabled]=\"saving()\">\u00D7</button>\n        </header>\n\n        <div class=\"form-grid\">\n          <label>Party *\n            <select [(ngModel)]=\"form.party_id\" name=\"party\"><option value=\"\">Select party</option>@for (party of parties(); track party.id) { <option [value]=\"party.id\">{{ party.name }}</option> }</select>\n          </label>\n          <label>Factory *\n            <select [(ngModel)]=\"form.factory_id\" name=\"factory\"><option value=\"\">Select factory</option>@for (factory of factories(); track factory.id) { <option [value]=\"factory.id\">{{ factory.name }}</option> }</select>\n          </label>\n          <label>Item *\n            <select [(ngModel)]=\"form.item_id\" name=\"item\"><option value=\"\">Select item</option>@for (item of items(); track item.id) { <option [value]=\"item.id\">{{ item.name }}</option> }</select>\n          </label>\n          <label>Receipt date *<input type=\"date\" [(ngModel)]=\"form.receipt_date\" name=\"receiptDate\"></label>\n          <div class=\"bale-quantity-row\">\n            <label>Bale number *<input [(ngModel)]=\"form.bale_number\" name=\"baleNumber\"></label>\n            <span class=\"quantity-multiplier\" aria-hidden=\"true\">X</span>\n            <label>Quantity *<input type=\"number\" min=\"1\" [(ngModel)]=\"form.quantity_received\" name=\"quantity\"></label>\n          </div>\n          <label>LR number *<input [(ngModel)]=\"form.lr_number\" name=\"lrNumber\"></label>\n          <label>Challan number<input [(ngModel)]=\"form.challan_number\" name=\"challanNumber\"></label>\n          <label>Challan date<input type=\"date\" [(ngModel)]=\"form.challan_date\" name=\"challanDate\"></label>\n          <label class=\"full\">Notes<textarea [(ngModel)]=\"form.notes\" name=\"notes\" rows=\"3\"></textarea></label>\n        </div>\n\n        @if (error()) { <div class=\"error-banner modal-error\">{{ error() }}</div> }\n        <footer>\n          <button type=\"button\" class=\"secondary\" (click)=\"closeModal()\" [disabled]=\"saving()\">Cancel</button>\n          <button type=\"button\" class=\"primary\" (click)=\"saveReceipt()\" [disabled]=\"saving()\">{{ saving() ? 'Saving...' : 'Record inward' }}</button>\n        </footer>\n      </section>\n    </div>\n  }\n\n  @if (editingReceiptId()) {\n    <div class=\"backdrop\" (click)=\"closeChallanEditor()\">\n      <section class=\"modal challan-modal\" role=\"dialog\" aria-modal=\"true\" aria-labelledby=\"challan-modal-title\" (click)=\"$event.stopPropagation()\">\n        <header>\n          <h2 id=\"challan-modal-title\">Edit challan details</h2>\n          <button type=\"button\" class=\"close\" (click)=\"closeChallanEditor()\" [disabled]=\"challanSaving()\">\u00D7</button>\n        </header>\n        <div class=\"form-grid\">\n          <label>Challan number *<input [(ngModel)]=\"challanForm.challan_number\" name=\"editChallanNumber\" maxlength=\"100\"></label>\n          <label>Challan date<input type=\"date\" [(ngModel)]=\"challanForm.challan_date\" name=\"editChallanDate\"></label>\n        </div>\n        @if (error()) { <div class=\"error-banner modal-error\">{{ error() }}</div> }\n        <footer>\n          <button type=\"button\" class=\"secondary\" (click)=\"closeChallanEditor()\" [disabled]=\"challanSaving()\">Cancel</button>\n          <button type=\"button\" class=\"primary\" (click)=\"saveChallan()\" [disabled]=\"challanSaving()\">{{ challanSaving() ? 'Saving...' : 'Save challan' }}</button>\n        </footer>\n      </section>\n    </div>\n  }\n}\n" }]
    }], () => [], null); })();
(() => { (typeof ngDevMode === "undefined" || ngDevMode) && i0.ɵsetClassDebugInfo(App, { className: "App", filePath: "src/app/app.ts", lineNumber: 19 }); })();
