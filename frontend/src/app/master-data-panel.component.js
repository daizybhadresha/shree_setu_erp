import { CommonModule } from '@angular/common';
import { Component, EventEmitter, Input, Output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import * as i0 from "@angular/core";
import * as i1 from "@angular/forms";
const _forTrack0 = ($index, $item) => $item.key;
const _forTrack1 = ($index, $item) => $item.id;
function MasterDataPanelComponent_For_12_Conditional_2_Template(rf, ctx) { if (rf & 1) {
    i0.ɵɵelementStart(0, "span", 12);
    i0.ɵɵtext(1);
    i0.ɵɵelementEnd();
} if (rf & 2) {
    const field_r1 = i0.ɵɵnextContext().$implicit;
    i0.ɵɵadvance();
    i0.ɵɵtextInterpolate(field_r1.optionalLabel);
} }
function MasterDataPanelComponent_For_12_Conditional_3_Template(rf, ctx) { if (rf & 1) {
    const _r2 = i0.ɵɵgetCurrentView();
    i0.ɵɵelementStart(0, "textarea", 15);
    i0.ɵɵcontrolCreate();
    i0.ɵɵtwoWayListener("ngModelChange", function MasterDataPanelComponent_For_12_Conditional_3_Template_textarea_ngModelChange_0_listener($event) { i0.ɵɵrestoreView(_r2); const field_r1 = i0.ɵɵnextContext().$implicit; const ctx_r2 = i0.ɵɵnextContext(); i0.ɵɵtwoWayBindingSet(ctx_r2.model[field_r1.key], $event) || (ctx_r2.model[field_r1.key] = $event); return i0.ɵɵresetView($event); });
    i0.ɵɵelementEnd();
} if (rf & 2) {
    const field_r1 = i0.ɵɵnextContext().$implicit;
    const ctx_r2 = i0.ɵɵnextContext();
    i0.ɵɵproperty("id", field_r1.key)("name", field_r1.key);
    i0.ɵɵtwoWayProperty("ngModel", ctx_r2.model[field_r1.key]);
    i0.ɵɵproperty("required", field_r1.required ?? false)("placeholder", field_r1.placeholder ?? "");
    i0.ɵɵattribute("maxlength", field_r1.maxLength ?? null);
    i0.ɵɵcontrol();
} }
function MasterDataPanelComponent_For_12_Conditional_4_Template(rf, ctx) { if (rf & 1) {
    const _r4 = i0.ɵɵgetCurrentView();
    i0.ɵɵelementStart(0, "input", 16);
    i0.ɵɵcontrolCreate();
    i0.ɵɵtwoWayListener("ngModelChange", function MasterDataPanelComponent_For_12_Conditional_4_Template_input_ngModelChange_0_listener($event) { i0.ɵɵrestoreView(_r4); const field_r1 = i0.ɵɵnextContext().$implicit; const ctx_r2 = i0.ɵɵnextContext(); i0.ɵɵtwoWayBindingSet(ctx_r2.model[field_r1.key], $event) || (ctx_r2.model[field_r1.key] = $event); return i0.ɵɵresetView($event); });
    i0.ɵɵelementEnd();
} if (rf & 2) {
    const field_r1 = i0.ɵɵnextContext().$implicit;
    const ctx_r2 = i0.ɵɵnextContext();
    i0.ɵɵproperty("id", field_r1.key)("name", field_r1.key);
    i0.ɵɵtwoWayProperty("ngModel", ctx_r2.model[field_r1.key]);
    i0.ɵɵproperty("type", field_r1.type)("required", field_r1.required ?? false)("placeholder", field_r1.placeholder ?? "");
    i0.ɵɵattribute("maxlength", field_r1.maxLength ?? null);
    i0.ɵɵcontrol();
} }
function MasterDataPanelComponent_For_12_Template(rf, ctx) { if (rf & 1) {
    i0.ɵɵelementStart(0, "label", 11);
    i0.ɵɵtext(1);
    i0.ɵɵconditionalCreate(2, MasterDataPanelComponent_For_12_Conditional_2_Template, 2, 1, "span", 12);
    i0.ɵɵelementEnd();
    i0.ɵɵconditionalCreate(3, MasterDataPanelComponent_For_12_Conditional_3_Template, 1, 6, "textarea", 13)(4, MasterDataPanelComponent_For_12_Conditional_4_Template, 1, 7, "input", 14);
} if (rf & 2) {
    const field_r1 = ctx.$implicit;
    i0.ɵɵproperty("for", field_r1.key);
    i0.ɵɵadvance();
    i0.ɵɵtextInterpolate1(" ", field_r1.label, " ");
    i0.ɵɵadvance();
    i0.ɵɵconditional(field_r1.optionalLabel ? 2 : -1);
    i0.ɵɵadvance();
    i0.ɵɵconditional(field_r1.type === "textarea" ? 3 : 4);
} }
function MasterDataPanelComponent_Conditional_15_Template(rf, ctx) { if (rf & 1) {
    const _r5 = i0.ɵɵgetCurrentView();
    i0.ɵɵelementStart(0, "button", 17);
    i0.ɵɵlistener("click", function MasterDataPanelComponent_Conditional_15_Template_button_click_0_listener() { i0.ɵɵrestoreView(_r5); const ctx_r2 = i0.ɵɵnextContext(); return i0.ɵɵresetView(ctx_r2.cancel.emit()); });
    i0.ɵɵtext(1, "Cancel");
    i0.ɵɵelementEnd();
} if (rf & 2) {
    const ctx_r2 = i0.ɵɵnextContext();
    i0.ɵɵproperty("disabled", ctx_r2.saving);
} }
function MasterDataPanelComponent_For_24_Conditional_6_Template(rf, ctx) { if (rf & 1) {
    i0.ɵɵelementStart(0, "small");
    i0.ɵɵtext(1);
    i0.ɵɵelementEnd();
} if (rf & 2) {
    const entry_r6 = i0.ɵɵnextContext().$implicit;
    i0.ɵɵadvance();
    i0.ɵɵtextInterpolate(entry_r6.details);
} }
function MasterDataPanelComponent_For_24_Conditional_7_Template(rf, ctx) { if (rf & 1) {
    const _r7 = i0.ɵɵgetCurrentView();
    i0.ɵɵelementStart(0, "button", 21);
    i0.ɵɵlistener("click", function MasterDataPanelComponent_For_24_Conditional_7_Template_button_click_0_listener() { i0.ɵɵrestoreView(_r7); const entry_r6 = i0.ɵɵnextContext().$implicit; const ctx_r2 = i0.ɵɵnextContext(); return i0.ɵɵresetView(ctx_r2.edit.emit(entry_r6)); });
    i0.ɵɵtext(1, "Edit");
    i0.ɵɵelementEnd();
} }
function MasterDataPanelComponent_For_24_Template(rf, ctx) { if (rf & 1) {
    i0.ɵɵelementStart(0, "li")(1, "span", 18);
    i0.ɵɵtext(2);
    i0.ɵɵelementEnd();
    i0.ɵɵelementStart(3, "span", 19)(4, "strong");
    i0.ɵɵtext(5);
    i0.ɵɵelementEnd();
    i0.ɵɵconditionalCreate(6, MasterDataPanelComponent_For_24_Conditional_6_Template, 2, 1, "small");
    i0.ɵɵelementEnd();
    i0.ɵɵconditionalCreate(7, MasterDataPanelComponent_For_24_Conditional_7_Template, 2, 0, "button", 20);
    i0.ɵɵelementEnd();
} if (rf & 2) {
    const entry_r6 = ctx.$implicit;
    const ctx_r2 = i0.ɵɵnextContext();
    i0.ɵɵadvance(2);
    i0.ɵɵtextInterpolate(ctx_r2.initials(entry_r6.name));
    i0.ɵɵadvance(3);
    i0.ɵɵtextInterpolate(entry_r6.name);
    i0.ɵɵadvance();
    i0.ɵɵconditional(entry_r6.details ? 6 : -1);
    i0.ɵɵadvance();
    i0.ɵɵconditional(ctx_r2.canEdit ? 7 : -1);
} }
function MasterDataPanelComponent_ForEmpty_25_Template(rf, ctx) { if (rf & 1) {
    i0.ɵɵelementStart(0, "li", 10);
    i0.ɵɵtext(1);
    i0.ɵɵelementEnd();
} if (rf & 2) {
    const ctx_r2 = i0.ɵɵnextContext();
    i0.ɵɵadvance();
    i0.ɵɵtextInterpolate(ctx_r2.emptyLabel);
} }
export class MasterDataPanelComponent {
    title = '';
    caption = 'DIRECTORY';
    fields = [];
    entries = [];
    model = {};
    saving = false;
    canEdit = false;
    submitLabel = 'Add';
    editing = false;
    listLabel = 'Saved records';
    emptyLabel = 'No records yet.';
    save = new EventEmitter();
    edit = new EventEmitter();
    cancel = new EventEmitter();
    get isValid() {
        return this.fields
            .filter(field => field.required)
            .every(field => Boolean(this.model[field.key]?.trim()));
    }
    initials(name) {
        return name.split(/\s+/).slice(0, 2).map(part => part[0]).join('').toUpperCase();
    }
    static ɵfac = function MasterDataPanelComponent_Factory(__ngFactoryType__) { return new (__ngFactoryType__ || MasterDataPanelComponent)(); };
    static ɵcmp = /*@__PURE__*/ i0.ɵɵdefineComponent({ type: MasterDataPanelComponent, selectors: [["app-master-data-panel"]], inputs: { title: "title", caption: "caption", fields: "fields", entries: "entries", model: "model", saving: "saving", canEdit: "canEdit", submitLabel: "submitLabel", editing: "editing", listLabel: "listLabel", emptyLabel: "emptyLabel" }, outputs: { save: "save", edit: "edit", cancel: "cancel" }, decls: 26, vars: 11, consts: [[1, "master-data-panel"], [1, "master-data-panel-heading"], [1, "master-data-content"], [1, "master-data-form", 3, "ngSubmit"], ["type", "submit", 1, "primary", 3, "disabled"], ["type", "button", 1, "master-data-cancel", 3, "disabled"], [1, "master-data-records"], [1, "master-data-list-heading"], [1, "master-data-list-count"], [1, "master-data-list"], [1, "master-data-empty"], [3, "for"], [1, "optional-label"], ["rows", "2", 3, "id", "name", "ngModel", "required", "placeholder"], [3, "id", "name", "ngModel", "type", "required", "placeholder"], ["rows", "2", 3, "ngModelChange", "id", "name", "ngModel", "required", "placeholder"], [3, "ngModelChange", "id", "name", "ngModel", "type", "required", "placeholder"], ["type", "button", 1, "master-data-cancel", 3, "click", "disabled"], [1, "master-data-initial"], [1, "master-data-details"], ["type", "button", 1, "master-data-edit"], ["type", "button", 1, "master-data-edit", 3, "click"]], template: function MasterDataPanelComponent_Template(rf, ctx) { if (rf & 1) {
            i0.ɵɵelementStart(0, "aside", 0)(1, "div", 1)(2, "div")(3, "p");
            i0.ɵɵtext(4);
            i0.ɵɵelementEnd();
            i0.ɵɵelementStart(5, "h2");
            i0.ɵɵtext(6);
            i0.ɵɵelementEnd()();
            i0.ɵɵelementStart(7, "span");
            i0.ɵɵtext(8);
            i0.ɵɵelementEnd()();
            i0.ɵɵelementStart(9, "div", 2)(10, "form", 3);
            i0.ɵɵlistener("ngSubmit", function MasterDataPanelComponent_Template_form_ngSubmit_10_listener() { return ctx.save.emit(); });
            i0.ɵɵrepeaterCreate(11, MasterDataPanelComponent_For_12_Template, 5, 4, null, null, _forTrack0);
            i0.ɵɵelementStart(13, "button", 4);
            i0.ɵɵtext(14);
            i0.ɵɵelementEnd();
            i0.ɵɵconditionalCreate(15, MasterDataPanelComponent_Conditional_15_Template, 2, 1, "button", 5);
            i0.ɵɵelementEnd();
            i0.ɵɵelementStart(16, "section", 6)(17, "div", 7)(18, "span");
            i0.ɵɵtext(19);
            i0.ɵɵelementEnd();
            i0.ɵɵelementStart(20, "span", 8);
            i0.ɵɵtext(21);
            i0.ɵɵelementEnd()();
            i0.ɵɵelementStart(22, "ul", 9);
            i0.ɵɵrepeaterCreate(23, MasterDataPanelComponent_For_24_Template, 8, 4, "li", null, _forTrack1, false, MasterDataPanelComponent_ForEmpty_25_Template, 2, 1, "li", 10);
            i0.ɵɵelementEnd()()()();
        } if (rf & 2) {
            i0.ɵɵattribute("aria-label", ctx.title + " management");
            i0.ɵɵadvance(4);
            i0.ɵɵtextInterpolate(ctx.caption);
            i0.ɵɵadvance(2);
            i0.ɵɵtextInterpolate(ctx.title);
            i0.ɵɵadvance(2);
            i0.ɵɵtextInterpolate(ctx.entries.length);
            i0.ɵɵadvance(3);
            i0.ɵɵrepeater(ctx.fields);
            i0.ɵɵadvance(2);
            i0.ɵɵproperty("disabled", ctx.saving || !ctx.isValid);
            i0.ɵɵadvance();
            i0.ɵɵtextInterpolate1(" ", ctx.saving ? "Saving..." : ctx.submitLabel, " ");
            i0.ɵɵadvance();
            i0.ɵɵconditional(ctx.editing ? 15 : -1);
            i0.ɵɵadvance();
            i0.ɵɵattribute("aria-label", ctx.listLabel);
            i0.ɵɵadvance(3);
            i0.ɵɵtextInterpolate(ctx.listLabel);
            i0.ɵɵadvance(2);
            i0.ɵɵtextInterpolate(ctx.entries.length);
            i0.ɵɵadvance(2);
            i0.ɵɵrepeater(ctx.entries);
        } }, dependencies: [CommonModule, FormsModule, i1.ɵNgNoValidate, i1.DefaultValueAccessor, i1.NgControlStatus, i1.NgControlStatusGroup, i1.RequiredValidator, i1.NgModel, i1.NgForm], encapsulation: 2 });
}
(() => { (typeof ngDevMode === "undefined" || ngDevMode) && i0.ɵsetClassMetadata(MasterDataPanelComponent, [{
        type: Component,
        args: [{
                selector: 'app-master-data-panel',
                imports: [CommonModule, FormsModule],
                template: `
    <aside class="master-data-panel" [attr.aria-label]="title + ' management'">
      <div class="master-data-panel-heading">
        <div>
          <p>{{ caption }}</p>
          <h2>{{ title }}</h2>
        </div>
        <span>{{ entries.length }}</span>
      </div>

      <div class="master-data-content">
        <form class="master-data-form" (ngSubmit)="save.emit()">
          @for (field of fields; track field.key) {
            <label [for]="field.key">
              {{ field.label }}
              @if (field.optionalLabel) { <span class="optional-label">{{ field.optionalLabel }}</span> }
            </label>
            @if (field.type === 'textarea') {
              <textarea [id]="field.key" [name]="field.key" [(ngModel)]="model[field.key]"
                [attr.maxlength]="field.maxLength ?? null" [required]="field.required ?? false"
                [placeholder]="field.placeholder ?? ''" rows="2"></textarea>
            } @else {
              <input [id]="field.key" [name]="field.key" [(ngModel)]="model[field.key]"
                [type]="field.type" [attr.maxlength]="field.maxLength ?? null"
                [required]="field.required ?? false" [placeholder]="field.placeholder ?? ''">
            }
          }
          <button type="submit" class="primary" [disabled]="saving || !isValid">
            {{ saving ? 'Saving...' : submitLabel }}
          </button>
          @if (editing) {
            <button type="button" class="master-data-cancel" [disabled]="saving" (click)="cancel.emit()">Cancel</button>
          }
        </form>

        <section class="master-data-records" [attr.aria-label]="listLabel">
          <div class="master-data-list-heading">
            <span>{{ listLabel }}</span>
            <span class="master-data-list-count">{{ entries.length }}</span>
          </div>
          <ul class="master-data-list">
            @for (entry of entries; track entry.id) {
              <li>
                <span class="master-data-initial">{{ initials(entry.name) }}</span>
                <span class="master-data-details">
                  <strong>{{ entry.name }}</strong>
                  @if (entry.details) { <small>{{ entry.details }}</small> }
                </span>
                @if (canEdit) {
                  <button type="button" class="master-data-edit" (click)="edit.emit(entry)">Edit</button>
                }
              </li>
            } @empty {
              <li class="master-data-empty">{{ emptyLabel }}</li>
            }
          </ul>
        </section>
      </div>
    </aside>
  `,
            }]
    }], null, { title: [{
            type: Input
        }], caption: [{
            type: Input
        }], fields: [{
            type: Input
        }], entries: [{
            type: Input
        }], model: [{
            type: Input
        }], saving: [{
            type: Input
        }], canEdit: [{
            type: Input
        }], submitLabel: [{
            type: Input
        }], editing: [{
            type: Input
        }], listLabel: [{
            type: Input
        }], emptyLabel: [{
            type: Input
        }], save: [{
            type: Output
        }], edit: [{
            type: Output
        }], cancel: [{
            type: Output
        }] }); })();
(() => { (typeof ngDevMode === "undefined" || ngDevMode) && i0.ɵsetClassDebugInfo(MasterDataPanelComponent, { className: "MasterDataPanelComponent", filePath: "src/app/master-data-panel.component.ts", lineNumber: 85 }); })();
