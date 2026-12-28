/**
 * Writes Excel workbooks people fill in and import again: headings that show what is required,
 * dropdowns (also of what was typed on another sheet), date and number checks, and highlights for
 * missing or repeated values. An .xlsx file is a zip of XML files, so this needs no package.
 */

/** Where the entries start: title, description, headings and hints come first, then a hidden row of keys. */
export const TEMPLATE_KEY_ROW = 5;
export const TEMPLATE_FIRST_ROW = TEMPLATE_KEY_ROW + 1;

export type TemplateList
  = | {
    values: string[];
    /** Suggestions: something else may be typed too. */
    open?: boolean;
  }
    /** Whatever is filled in under this column of another sheet of the same workbook. */
  | { sheet: string; column: string };

export interface TemplateColumn {
  key: string;
  label: string;
  /** An example or a short rule, under the heading. */
  hint?: string;
  /** Shown beside a cell when it is selected. */
  help?: string;
  required?: boolean;
  type?: "text" | "code" | "number" | "date" | "list";
  list?: TemplateList;
  min?: number;
  max?: number;
  maxlength?: number;
  /** In characters. */
  width?: number;
  /** Highlights a value that is used twice. */
  unique?: boolean;
}

interface SheetBase {
  /** Written into the file, so the import knows the sheet in every language. */
  key: string;
  name: string;
  title: string;
  description: string;
  columns: TemplateColumn[];
  /** Protects what is filled in already, which looks like any other cell; empty cells can still be filled. */
  locked?: boolean;
}

export interface TemplateSheet extends SheetBase {
  layout: "table";
  /** Entries that are there already: cells by column key; dates as `YYYY-MM-DD`. */
  rows: Partial<Record<string, string>>[];
  /** Rows that get dropdowns and checks. */
  capacity: number;
  /** Columns that stay in view. */
  freeze?: number;
}

/** One entry, written from top to bottom. */
export interface TemplateForm extends SheetBase {
  layout: "form";
  values: Partial<Record<string, string>>;
}

export interface TemplateGuide {
  name: string;
  title: string;
  steps: string[];
  legend: { required: string; optional: string; missing: string; repeated: string };
  headings: [sheet: string, about: string, filled: string];
}

/** Messages of the checks; `{…}` was already filled in. */
export interface TemplateMessages {
  invalid: string;
  list: string;
  date: string;
  number: (min: number, max: number) => string;
  code: string;
  long: (max: number) => string;
}

export interface TemplateWorkbook {
  sheets: (TemplateSheet | TemplateForm)[];
  guide?: TemplateGuide;
  messages: TemplateMessages;
  /** `RRGGBB`, dark enough for white text. */
  color: string;
}

const LISTS = "Lists";
const styles = {
  title: 1,
  muted: 2,
  required: 3,
  optional: 4,
  hint: 5,
  text: 6,
  date: 7,
  number: 8,
  key: 9,
  link: 10,
  body: 11,
  missing: 12,
  repeated: 13,
  lockedText: 14,
  lockedDate: 15,
  lockedNumber: 16,
} as const;

const lockedStyles: Partial<Record<number, number>> = {
  [styles.text]: styles.lockedText,
  [styles.date]: styles.lockedDate,
  [styles.number]: styles.lockedNumber,
};

function xml(value: string): string {
  return value
    // Characters XML does not allow at all.
    // eslint-disable-next-line no-control-regex
    .replace(/[\0-\x08\v\f\x0E-\x1F\uFFFE\uFFFF]/g, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/** 0 → `A`, 27 → `AB`. */
export function columnLetter(index: number): string {
  let letters = "";
  for (let rest = index + 1; rest > 0; rest = Math.floor((rest - 1) / 26)) {
    letters = String.fromCharCode(65 + (rest - 1) % 26) + letters;
  }
  return letters;
}

/** A sheet name Excel accepts: 31 characters, without the ones formulas use. */
export function safeSheetName(name: string): string {
  return name.replace(/[[\]:*?/\\]/g, " ").replace(/^'+|'+$/g, "").trim().slice(0, 31);
}

function quoted(name: string): string {
  return `'${name.replace(/'/g, "''")}'`;
}

function textCell(reference: string, value: string, style: number): string {
  return value === ""
    ? `<c r="${reference}" s="${style}"/>`
    : `<c r="${reference}" s="${style}" t="inlineStr"><is><t xml:space="preserve">${xml(value)}</t></is></c>`;
}

/** Days since 30 December 1899, as Excel counts them. */
function dateSerial(iso: string): number | null {
  const time = Date.parse(`${iso}T00:00:00Z`);
  return Number.isNaN(time)
    ? null
    : Math.round((time - Date.UTC(1899, 11, 30)) / 86_400_000);
}

function valueCell(reference: string, value: string, column: TemplateColumn, locked = false): string {
  const style = locked && value !== ""
    ? lockedStyles[columnStyle(column)]!
    : columnStyle(column);
  if (column.type === "date") {
    const serial = value
      ? dateSerial(value)
      : null;
    return serial === null
      ? textCell(reference, value, style)
      : `<c r="${reference}" s="${style}"><v>${serial}</v></c>`;
  }
  if (column.type === "number") {
    return value !== "" && Number.isFinite(Number(value))
      ? `<c r="${reference}" s="${style}"><v>${Number(value)}</v></c>`
      : textCell(reference, value, style);
  }
  return textCell(reference, value, style);
}

function heading(reference: string, column: TemplateColumn): string {
  if (!column.required) return textCell(reference, column.label, styles.optional);
  return textCell(reference, `${column.label} *`, styles.required);
}

function row(number: number, cells: string[], attributes = ""): string {
  return `<row r="${number}"${attributes}>${cells.join("")}</row>`;
}

function columnStyle(column: TemplateColumn): number {
  return column.type === "date"
    ? styles.date
    : column.type === "number"
      ? styles.number
      : styles.text;
}

function columnWidth(column: TemplateColumn): number {
  return column.width ?? Math.min(34, Math.max(13, column.label.length + 5, (column.hint?.length ?? 0) * 0.85));
}

/** Excel refuses a file whose messages are longer than this. */
function attribute(value: string, limit: number): string {
  return xml(value.length > limit
    ? `${value.slice(0, limit - 1)}…`
    : value);
}

function validation(
  column: TemplateColumn,
  range: string,
  firstCell: string,
  listName: string | null,
  messages: TemplateMessages,
): string {
  let rule = "";
  let formulas = "";
  let error = "";
  if (listName) {
    rule = "type=\"list\"";
    formulas = `<formula1>${listName}</formula1>`;
    error = messages.list;
  }
  else if (column.type === "date") {
    // A real date cell, so Excel online shows its calendar. 1 January 1920 to 31 December 2099.
    rule = "type=\"date\" operator=\"between\"";
    formulas = "<formula1>7306</formula1><formula2>73050</formula2>";
    error = messages.date;
  }
  else if (column.type === "number") {
    const min = column.min ?? 0;
    const max = column.max ?? 999_999;
    rule = "type=\"decimal\" operator=\"between\"";
    formulas = `<formula1>${min}</formula1><formula2>${max}</formula2>`;
    error = messages.number(min, max);
  }
  else if (column.type === "code") {
    rule = "type=\"custom\"";
    formulas = `<formula1>AND(LEN(${firstCell})&lt;=${column.maxlength ?? 24},ISERROR(FIND(" ",TRIM(${firstCell}))))</formula1>`;
    error = messages.code;
  }
  else if (column.maxlength) {
    rule = "type=\"textLength\" operator=\"lessThanOrEqual\"";
    formulas = `<formula1>${column.maxlength}</formula1>`;
    error = messages.long(column.maxlength);
  }
  const help = column.help ?? column.hint ?? "";
  if (!rule && !help) return "";
  // With "ignore blank", Excel accepts any word as soon as the list has an empty line.
  const blank = listName
    ? "0"
    : "1";
  const strict = column.list && "values" in column.list && column.list.open
    ? "0"
    : "1";
  return `<dataValidation ${rule} allowBlank="${blank}" showInputMessage="1" showErrorMessage="${strict}"`
    + ` errorTitle="${attribute(messages.invalid, 32)}" error="${attribute(error, 225)}"`
    + `${help
      ? ` promptTitle="${attribute(column.label, 32)}" prompt="${attribute(help, 255)}"`
      : ""}`
      + ` sqref="${range}">${formulas}</dataValidation>`;
}

const NAMESPACE = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
const RELATIONS = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const HEADER = "<?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"yes\"?>\n";

interface SheetParts {
  tab: string;
  view: string;
  cols: string;
  rows: string[];
  formatting?: string;
  validations?: string[];
  links?: string;
  locked?: boolean;
}

function worksheet({ tab, view, cols, rows, formatting = "", validations = [], links = "", locked = false }: SheetParts): string {
  const rules = validations.filter(Boolean);
  return `${HEADER}<worksheet xmlns="${NAMESPACE}" xmlns:r="${RELATIONS}">`
    + `<sheetPr><tabColor rgb="FF${tab}"/><pageSetUpPr fitToPage="1"/></sheetPr>`
    + `<sheetViews><sheetView showGridLines="0" workbookViewId="0">${view}</sheetView></sheetViews>`
    + `<sheetFormatPr defaultRowHeight="18" customHeight="1"/><cols>${cols}</cols>`
    + `<sheetData>${rows.join("")}</sheetData>`
    // Without a password: it prevents mistakes, and the import checks everything again anyway.
    + `${locked
      ? "<sheetProtection sheet=\"1\" objects=\"1\" scenarios=\"1\" formatCells=\"0\" formatColumns=\"0\" formatRows=\"0\"/>"
      : ""}${formatting}`
      + `${rules.length > 0
        ? `<dataValidations count="${rules.length}">${rules.join("")}</dataValidations>`
        : ""}`
        + `${links
          ? `<hyperlinks>${links}</hyperlinks>`
          : ""}`
          + "<pageMargins left=\"0.5\" right=\"0.5\" top=\"0.5\" bottom=\"0.5\" header=\"0.3\" footer=\"0.3\"/>"
          + "<pageSetup orientation=\"landscape\" fitToHeight=\"0\"/></worksheet>";
}

function stylesheet(color: string): string {
  const font = (extra: string, size = 11) => `<font>${extra}<sz val="${size}"/>COLOR<name val="Calibri"/><family val="2"/></font>`;
  const colored = (text: string, value: string) => text.replace("COLOR", `<color rgb="FF${value}"/>`);
  const fill = (value: string) => `<fill><patternFill patternType="solid"><fgColor rgb="FF${value}"/><bgColor indexed="64"/></patternFill></fill>`;
  const side = (name: string) => `<${name} style="thin"><color rgb="FFE4E4E7"/></${name}>`;
  const cell = (fontId: number, fillId: number, borderId: number, numberFormat: number, alignment = "", open = false) =>
    `<xf numFmtId="${numberFormat}" fontId="${fontId}" fillId="${fillId}" borderId="${borderId}" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1"`
    + `${alignment
      ? ` applyAlignment="1" applyProtection="1"><alignment ${alignment}/>${open
        ? "<protection locked=\"0\"/>"
        : ""}</xf>`
      : "/>"}`;
  const TEXT = 49;
  const DATE = 164;
  const fonts = [
    colored(font(""), "27272A"),
    colored(font("<b/>", 16), "18181B"),
    colored(font("", 10), "71717A"),
    colored(font("<b/>"), "FFFFFF"),
    colored(font("<b/>"), "3F3F46"),
    colored(font("<u/>"), color),
  ];
  const fills = [
    "<fill><patternFill patternType=\"none\"/></fill>",
    "<fill><patternFill patternType=\"gray125\"/></fill>",
    fill(color),
    fill("E4E4E7"),
    fill("FECACA"),
    fill("FDE68A"),
  ];
  const cells = [
    cell(0, 0, 0, 0),
    cell(1, 0, 0, 0, "vertical=\"center\""),
    cell(2, 0, 0, 0, "vertical=\"center\""),
    cell(3, 2, 1, 0, "vertical=\"center\""),
    cell(4, 3, 1, 0, "vertical=\"center\""),
    cell(2, 0, 1, 0, "vertical=\"center\""),
    cell(0, 0, 1, TEXT, "vertical=\"center\"", true),
    cell(0, 0, 1, DATE, "horizontal=\"left\" vertical=\"center\"", true),
    cell(0, 0, 1, 0, "horizontal=\"left\" vertical=\"center\"", true),
    cell(2, 0, 0, TEXT),
    cell(5, 0, 1, 0, "vertical=\"center\""),
    cell(0, 0, 0, 0, "vertical=\"center\" wrapText=\"1\""),
    cell(0, 4, 1, 0, "vertical=\"center\""),
    cell(0, 5, 1, 0, "vertical=\"center\""),
    cell(0, 0, 1, TEXT, "vertical=\"center\""),
    cell(0, 0, 1, DATE, "horizontal=\"left\" vertical=\"center\""),
    cell(0, 0, 1, 0, "horizontal=\"left\" vertical=\"center\""),
  ];
  return `${HEADER}<styleSheet xmlns="${NAMESPACE}">`
    + `<numFmts count="1"><numFmt numFmtId="${DATE}" formatCode="dd/mm/yyyy"/></numFmts>`
    + `<fonts count="${fonts.length}">${fonts.join("")}</fonts><fills count="${fills.length}">${fills.join("")}</fills>`
    + `<borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border>${side("left")}${side("right")}${side("top")}${side("bottom")}<diagonal/></border></borders>`
    + "<cellStyleXfs count=\"1\"><xf numFmtId=\"0\" fontId=\"0\" fillId=\"0\" borderId=\"0\"/></cellStyleXfs>"
    + `<cellXfs count="${cells.length}">${cells.join("")}</cellXfs>`
    + "<cellStyles count=\"1\"><cellStyle name=\"Normal\" xfId=\"0\" builtinId=\"0\"/></cellStyles>"
    + "<dxfs count=\"2\"><dxf><fill><patternFill patternType=\"solid\"><bgColor rgb=\"FFFECACA\"/></patternFill></fill></dxf>"
    + "<dxf><fill><patternFill patternType=\"solid\"><bgColor rgb=\"FFFDE68A\"/></patternFill></fill></dxf></dxfs></styleSheet>";
}

/** The files inside the workbook, by path. */
export function workbookParts(workbook: TemplateWorkbook): Map<string, string> {
  const { sheets, guide, messages, color } = workbook;
  const names = new Map(sheets.map(sheet => [
    sheet.key,
    safeSheetName(sheet.name),
  ]));
  const byKey = new Map(sheets.map(sheet => [sheet.key, sheet]));
  const definedNames: string[] = [];
  const fixedLists: string[][] = [];
  const listNames = new Map<string, string>();

  /** The defined name a dropdown reads; fixed choices go to a hidden sheet. */
  function listName(list: TemplateList): string | null {
    const id = JSON.stringify(list);
    const known = listNames.get(id);
    if (known) return known;
    const name = `list_${listNames.size + 1}`;
    if ("values" in list) {
      if (list.values.length === 0) return null;
      const letter = columnLetter(fixedLists.length);
      fixedLists.push(list.values);
      definedNames.push(`<definedName name="${name}">${LISTS}!$${letter}$1:$${letter}$${list.values.length}</definedName>`);
    }
    else {
      const source = byKey.get(list.sheet);
      const column = source?.columns.findIndex(item => item.key === list.column) ?? -1;
      if (source?.layout !== "table" || column < 0) return null;
      const letter = columnLetter(column);
      const sheet = quoted(names.get(source.key)!);
      const range = `${sheet}!$${letter}$${TEMPLATE_FIRST_ROW}:$${letter}$${TEMPLATE_KEY_ROW + source.capacity}`;
      // Ends at the last filled cell, so the dropdown has no empty lines and still refuses other words.
      const formula = `OFFSET(${sheet}!$${letter}$${TEMPLATE_FIRST_ROW},0,0,MAX(1,SUMPRODUCT(MAX((${range}<>"")*ROW(${range})))-${TEMPLATE_KEY_ROW}),1)`;
      definedNames.push(`<definedName name="${name}">${xml(formula)}</definedName>`);
    }
    listNames.set(id, name);
    return name;
  }

  function tableSheet(sheet: TemplateSheet): string {
    const { columns } = sheet;
    const last = TEMPLATE_KEY_ROW + Math.max(sheet.capacity, sheet.rows.length);
    const lastLetter = columnLetter(columns.length - 1);
    const freeze = sheet.freeze ?? 1;
    const corner = `${columnLetter(freeze)}${TEMPLATE_FIRST_ROW}`;
    const letters = columns.map((_, index) => columnLetter(index));
    const formatting = columns.flatMap((column, index) => {
      const range = `${letters[index]}${TEMPLATE_FIRST_ROW}:${letters[index]}${last}`;
      const cell = `${letters[index]}${TEMPLATE_FIRST_ROW}`;
      return [
        ...(column.required
          ? [`<conditionalFormatting sqref="${range}"><cfRule type="expression" dxfId="0" priority="${index * 2 + 1}"><formula>AND(COUNTA($A${TEMPLATE_FIRST_ROW}:$${lastLetter}${TEMPLATE_FIRST_ROW})&gt;0,LEN(TRIM(${cell}))=0)</formula></cfRule></conditionalFormatting>`]
          : []),
        ...(column.unique
          ? [`<conditionalFormatting sqref="${range}"><cfRule type="duplicateValues" dxfId="1" priority="${index * 2 + 2}"/></conditionalFormatting>`]
          : []),
      ];
    });
    return worksheet({
      tab: columns.some(column => column.required)
        ? color
        : "A1A1AA",
      view: `<pane xSplit="${freeze}" ySplit="${TEMPLATE_KEY_ROW}" topLeftCell="${corner}" activePane="bottomRight" state="frozen"/><selection pane="bottomRight" activeCell="A${TEMPLATE_FIRST_ROW}" sqref="A${TEMPLATE_FIRST_ROW}"/>`,
      cols: columns.map((column, index) =>
        `<col min="${index + 1}" max="${index + 1}" width="${columnWidth(column).toFixed(1)}" style="${columnStyle(column)}" customWidth="1"/>`).join(""),
      rows: [
        // Styled across, or the borders of the columns below would run through the title.
        row(1, letters.map((letter, index) => textCell(`${letter}1`, index === 0
          ? sheet.title
          : "", styles.title)), " ht=\"30\" customHeight=\"1\""),
        row(2, letters.map((letter, index) => textCell(`${letter}2`, index === 0
          ? sheet.description
          : "", styles.muted)), " ht=\"22\" customHeight=\"1\""),
        row(3, columns.map((column, index) => heading(`${letters[index]}3`, column)), " ht=\"26\" customHeight=\"1\""),
        row(4, columns.map((column, index) => textCell(`${letters[index]}4`, column.hint ?? "", styles.hint)), " ht=\"20\" customHeight=\"1\""),
        row(TEMPLATE_KEY_ROW, columns.map((column, index) =>
          textCell(`${letters[index]}${TEMPLATE_KEY_ROW}`, `${sheet.key}.${column.key}`, styles.key)), " hidden=\"1\""),
        ...sheet.rows.map((entry, at) => row(TEMPLATE_FIRST_ROW + at, columns.map((column, index) =>
          valueCell(`${letters[index]}${TEMPLATE_FIRST_ROW + at}`, entry[column.key] ?? "", column, sheet.locked)), " ht=\"18\" customHeight=\"1\"")),
      ],
      formatting: formatting.join(""),
      validations: columns.map((column, index) => validation(
        column,
        `${letters[index]}${TEMPLATE_FIRST_ROW}:${letters[index]}${last}`,
        `${letters[index]}${TEMPLATE_FIRST_ROW}`,
        column.list
          ? listName(column.list)
          : null,
        messages,
      )),
      locked: sheet.locked,
    });
  }

  function formSheet(sheet: TemplateForm): string {
    const at = (index: number) => TEMPLATE_FIRST_ROW + index;
    return worksheet({
      tab: color,
      view: `<selection activeCell="C${TEMPLATE_FIRST_ROW}" sqref="C${TEMPLATE_FIRST_ROW}"/>`,
      cols: "<col min=\"1\" max=\"1\" width=\"4\" hidden=\"1\" customWidth=\"1\"/><col min=\"2\" max=\"2\" width=\"30\" customWidth=\"1\"/><col min=\"3\" max=\"3\" width=\"44\" customWidth=\"1\"/><col min=\"4\" max=\"4\" width=\"60\" customWidth=\"1\"/>",
      rows: [
        row(1, [
          textCell("B1", sheet.title, styles.title),
        ], " ht=\"30\" customHeight=\"1\""),
        row(2, [
          textCell("B2", sheet.description, styles.muted),
        ], " ht=\"22\" customHeight=\"1\""),
        ...sheet.columns.map((column, index) => row(at(index), [
          textCell(`A${at(index)}`, `${sheet.key}.${column.key}`, styles.key),
          heading(`B${at(index)}`, column),
          valueCell(`C${at(index)}`, sheet.values[column.key] ?? "", column, sheet.locked),
          textCell(`D${at(index)}`, column.hint ?? "", styles.muted),
        ], " ht=\"22\" customHeight=\"1\"")),
      ],
      formatting: sheet.columns.map((column, index) => column.required
        ? `<conditionalFormatting sqref="C${at(index)}"><cfRule type="expression" dxfId="0" priority="${index + 1}"><formula>LEN(TRIM(C${at(index)}))=0</formula></cfRule></conditionalFormatting>`
        : "").join(""),
      validations: sheet.columns.map((column, index) => validation(
        column,
        `C${at(index)}`,
        `C${at(index)}`,
        column.list
          ? listName(column.list)
          : null,
        messages,
      )),
      locked: sheet.locked,
    });
  }

  function guideSheet(content: TemplateGuide): string {
    const legendRow = 4 + content.steps.length;
    const tableRow = legendRow + 3;
    const filled = (sheet: TemplateSheet | TemplateForm) => {
      const name = quoted(names.get(sheet.key)!);
      if (sheet.layout === "form") {
        const first = TEMPLATE_FIRST_ROW;
        return { formula: `COUNTA(${name}!C${first}:C${first + sheet.columns.length - 1})`, value: Object.values(sheet.values).filter(Boolean).length };
      }
      const main = columnLetter(Math.max(0, sheet.columns.findIndex(column => column.required)));
      return { formula: `COUNTA(${name}!${main}${TEMPLATE_FIRST_ROW}:${main}${TEMPLATE_KEY_ROW + sheet.capacity})`, value: sheet.rows.length };
    };
    return worksheet({
      tab: "18181B",
      view: "",
      cols: "<col min=\"1\" max=\"1\" width=\"30\" customWidth=\"1\"/><col min=\"2\" max=\"2\" width=\"84\" customWidth=\"1\"/><col min=\"3\" max=\"3\" width=\"14\" customWidth=\"1\"/>",
      rows: [
        row(1, [
          textCell("A1", content.title, styles.title),
        ], " ht=\"34\" customHeight=\"1\""),
        ...content.steps.map((step, index) => row(2 + index, [
          textCell(`A${2 + index}`, `${index + 1}.  ${step}`, styles.muted),
        ], " ht=\"20\" customHeight=\"1\"")),
        row(legendRow, [
          textCell(`A${legendRow}`, content.legend.required, styles.required),
          textCell(`B${legendRow}`, content.legend.missing, styles.missing),
        ], " ht=\"22\" customHeight=\"1\""),
        row(legendRow + 1, [
          textCell(`A${legendRow + 1}`, content.legend.optional, styles.optional),
          textCell(`B${legendRow + 1}`, content.legend.repeated, styles.repeated),
        ], " ht=\"22\" customHeight=\"1\""),
        row(tableRow, content.headings.map((text, index) => textCell(`${columnLetter(index)}${tableRow}`, text, styles.optional)), " ht=\"26\" customHeight=\"1\""),
        ...sheets.map((sheet, index) => {
          const line = tableRow + 1 + index;
          const { formula, value } = filled(sheet);
          return row(line, [
            textCell(`A${line}`, `${index + 1}.  ${names.get(sheet.key)}`, styles.link),
            textCell(`B${line}`, sheet.description, styles.text),
            `<c r="C${line}" s="${styles.number}"><f>${xml(formula)}</f><v>${value}</v></c>`,
          ], " ht=\"22\" customHeight=\"1\"");
        }),
      ],
      links: sheets.map((sheet, index) =>
        `<hyperlink ref="A${tableRow + 1 + index}" location="${xml(`${quoted(names.get(sheet.key)!)}!A1`)}" display="${xml(names.get(sheet.key)!)}"/>`).join(""),
    });
  }

  const pages = [
    ...(guide
      ? [
          {
            name: safeSheetName(guide.name),
            content: guideSheet(guide),
            hidden: false,
          },
        ]
      : []),
    ...sheets.map(sheet => ({
      name: names.get(sheet.key)!,
      content: sheet.layout === "form"
        ? formSheet(sheet)
        : tableSheet(sheet),
      hidden: false,
    })),
  ];
  if (fixedLists.length > 0) {
    const longest = Math.max(...fixedLists.map(list => list.length));
    pages.push({
      name: LISTS,
      hidden: true,
      content: worksheet({
        tab: "A1A1AA",
        view: "",
        cols: `<col min="1" max="${fixedLists.length}" width="24" customWidth="1"/>`,
        rows: Array.from({ length: longest }, (_, index) => row(index + 1, fixedLists.flatMap((list, at) => list[index] === undefined
          ? []
          : [
              textCell(`${columnLetter(at)}${index + 1}`, list[index], 0),
            ]))),
      }),
    });
  }

  const parts = new Map<string, string>();
  const sheetType = "application/vnd.openxmlformats-officedocument.spreadsheetml";
  parts.set("[Content_Types].xml", `${HEADER}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">`
  + "<Default Extension=\"rels\" ContentType=\"application/vnd.openxmlformats-package.relationships+xml\"/><Default Extension=\"xml\" ContentType=\"application/xml\"/>"
  + `<Override PartName="/xl/workbook.xml" ContentType="${sheetType}.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="${sheetType}.styles+xml"/>`
  + `${pages.map((_, index) => `<Override PartName="/xl/worksheets/sheet${index + 1}.xml" ContentType="${sheetType}.worksheet+xml"/>`).join("")}</Types>`);
  parts.set("_rels/.rels", `${HEADER}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${RELATIONS}/officeDocument" Target="xl/workbook.xml"/></Relationships>`);
  parts.set("xl/workbook.xml", `${HEADER}<workbook xmlns="${NAMESPACE}" xmlns:r="${RELATIONS}"><bookViews><workbookView activeTab="0"/></bookViews>`
  + `<sheets>${pages.map((page, index) => `<sheet name="${xml(page.name)}" sheetId="${index + 1}"${page.hidden ? " state=\"hidden\"" : ""} r:id="rId${index + 1}"/>`).join("")}</sheets>`
  + `${definedNames.length > 0
    ? `<definedNames>${definedNames.join("")}</definedNames>`
    : ""}<calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>`);
  parts.set("xl/_rels/workbook.xml.rels", `${HEADER}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">`
  + `${pages.map((_, index) => `<Relationship Id="rId${index + 1}" Type="${RELATIONS}/worksheet" Target="worksheets/sheet${index + 1}.xml"/>`).join("")}`
  + `<Relationship Id="rId${pages.length + 1}" Type="${RELATIONS}/styles" Target="styles.xml"/></Relationships>`);
  parts.set("xl/styles.xml", stylesheet(color));
  pages.forEach((page, index) => parts.set(`xl/worksheets/sheet${index + 1}.xml`, page.content));
  return parts;
}

const crcTable = Uint32Array.from({ length: 256 }, (_, index) => {
  let value = index;
  for (let bit = 0; bit < 8; bit++) {
    value = value & 1
      ? (value >>> 1) ^ 0xEDB88320
      : value >>> 1;
  }
  return value;
});

function crc32(bytes: Uint8Array): number {
  let crc = 0xFFFFFFFF;
  for (const byte of bytes) crc = (crc >>> 8) ^ crcTable[(crc ^ byte) & 0xFF]!;
  return (crc ^ 0xFFFFFFFF) >>> 0;
}

async function zip(parts: Map<string, string>): Promise<Uint8Array<ArrayBuffer>[]> {
  const encoder = new TextEncoder();
  const files: Uint8Array<ArrayBuffer>[] = [];
  const directory: Uint8Array<ArrayBuffer>[] = [];
  let offset = 0;

  for (const [path, content] of parts) {
    const name = encoder.encode(path);
    const bytes = encoder.encode(content);
    const packed = new Uint8Array(await new Response(
      new Blob([bytes]).stream().pipeThrough(new CompressionStream("deflate-raw")),
    ).arrayBuffer());

    // The same 26 bytes stand before the file and in the directory.
    const shared = new Uint8Array(26);
    const view = new DataView(shared.buffer);
    view.setUint16(0, 20, true);
    view.setUint16(2, 0x0800, true);
    view.setUint16(4, 8, true);
    // 1 January 2026; a fixed date keeps two equal templates equal.
    view.setUint16(8, (46 << 9) | (1 << 5) | 1, true);
    view.setUint32(10, crc32(bytes), true);
    view.setUint32(14, packed.length, true);
    view.setUint32(18, bytes.length, true);
    view.setUint16(22, name.length, true);

    const entry = new Uint8Array(46);
    entry.set([0x50, 0x4B, 0x01, 0x02, 20, 0]);
    entry.set(shared, 6);
    new DataView(entry.buffer).setUint32(42, offset, true);

    files.push(new Uint8Array([0x50, 0x4B, 0x03, 0x04]), shared, name, packed);
    directory.push(entry, name);
    offset += 30 + name.length + packed.length;
  }

  const end = new Uint8Array(22);
  const view = new DataView(end.buffer);
  view.setUint32(0, 0x06054B50, true);
  view.setUint16(8, parts.size, true);
  view.setUint16(10, parts.size, true);
  view.setUint32(12, directory.reduce((sum, item) => sum + item.length, 0), true);
  view.setUint32(16, offset, true);
  return [
    ...files,
    ...directory,
    end,
  ];
}

export const WORKBOOK_TYPE = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

export async function buildWorkbook(workbook: TemplateWorkbook): Promise<Blob> {
  return new Blob(await zip(workbookParts(workbook)), { type: WORKBOOK_TYPE });
}
