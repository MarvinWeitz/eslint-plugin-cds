import { COMMON_DEFINITIONS } from "./common";
import type {
  Column,
  CSN,
  Definition,
  Element,
  Extension,
  Query,
  Ref,
  RefSegment,
  Select,
  Source,
} from "./types/cds";

/** Elements by name. The value is undefined when only the name is known, not the definition. */
export type Elements = Map<string, Element | undefined>;

export interface ElementsOf {
  elements: Elements;
  /** False when there can be more elements, because the file doesn't show an include or a source. */
  complete: boolean;
}

/** A column or element, as the path to it in one source of a query. */
export interface SourcePath {
  /** The alias of the source, or undefined when the file doesn't show which source has the element. */
  alias?: string;
  path: Ref;
}

/**
 * Answers questions about the definitions of one file. `extend` statements, includes and types in
 * the same file are followed. What comes from other files is unknown, except for `@sap/cds/common`.
 */
export class Model {
  readonly definitions: Record<string, Definition>;
  readonly extensions: Extension[];
  private readonly usesCommon: boolean;
  /** The `annotate` and `extend` statements by the name of their target. */
  private readonly extensionsByTarget: Map<string | undefined, Extension[]>;
  private readonly elementsCache = new Map<string, ElementsOf | undefined>();
  /** The elements whose type is being followed, to stop at types that refer to each other. */
  private readonly following = new Set<Element>();

  constructor(readonly csn: CSN) {
    this.definitions = csn.definitions ?? {};
    this.extensions = csn.extensions ?? [];
    this.usesCommon = csn.requires?.includes("@sap/cds/common") ?? false;
    this.extensionsByTarget = Map.groupBy(this.extensions, ({ annotate, extend }) => annotate ?? extend);
  }

  private find(name: string): Definition | undefined {
    if (Object.hasOwn(this.definitions, name)) return this.definitions[name];
    return this.usesCommon && Object.hasOwn(COMMON_DEFINITIONS, name) ? COMMON_DEFINITIONS[name] : undefined;
  }

  /** A definition of this file with the `annotate` and `extend` statements for it. */
  statementsOf(name: string): (Definition | Extension)[] {
    const definition = Object.hasOwn(this.definitions, name) ? [this.definitions[name]] : [];
    return [...definition, ...(this.extensionsByTarget.get(name) ?? [])];
  }

  /** The aspects a definition includes, directly or through other aspects. */
  includesOf(name: string, seen = new Set<string>()): Set<string> {
    const statements = [this.find(name), ...(this.extensionsByTarget.get(name) ?? [])];
    for (const include of statements.flatMap((statement) => statement?.includes ?? [])) {
      if (seen.has(include)) continue;
      seen.add(include);
      this.includesOf(include, seen);
    }
    return seen;
  }

  /** The elements of an entity, aspect or structured type, or undefined when it is in another file. */
  elementsOf(name: string): ElementsOf | undefined {
    if (!this.elementsCache.has(name)) {
      this.elementsCache.set(name, undefined); // for definitions that refer to themselves
      const definition = this.find(name);
      if (definition) this.elementsCache.set(name, this.collectElements(name, definition));
    }
    return this.elementsCache.get(name);
  }

  private collectElements(name: string, definition: Definition): ElementsOf {
    const elements: Elements = new Map();
    let complete = true;
    const addAll = (other: ElementsOf | undefined) => {
      other?.elements.forEach((element, key) => elements.set(key, element));
      complete &&= other?.complete ?? false;
    };

    const extensions = (this.extensionsByTarget.get(name) ?? []).filter(({ extend }) => extend);
    for (const statement of [definition, ...extensions]) {
      for (const include of statement.includes ?? []) addAll(this.elementsOf(include));
    }
    const select = selectsOf(definition)[0];
    if (select) {
      const columns = extensions.flatMap((extension) => extension.columns ?? []);
      addAll(this.columnsOf(select, columns));
    }
    // An alias of a structured type, or an entity that is typed with one
    if (typeof definition.type === "string" && !definition.type.startsWith("cds.")) {
      addAll(this.elementsOf(definition.type));
    }
    for (const statement of [definition, ...extensions]) {
      for (const [key, element] of Object.entries(statement.elements ?? {})) {
        elements.set(key, element.kind === "extend" ? extendElement(elements.get(key), element) : element);
      }
    }
    return { elements, complete };
  }

  /** The elements that a query or projection has because of its columns. */
  private columnsOf(select: Select, added: (Column | "*")[]): ElementsOf {
    const elements: Elements = new Map();
    let complete = true;
    const sources = this.sourcesOf(select);
    const columns = [...(select.columns ?? ["*" as const]), ...added];

    if (columns.includes("*")) {
      const excluded = new Set(select.excluding);
      for (const source of sources.values()) {
        const fromSource = source === undefined ? undefined : this.elementsOf(source);
        fromSource?.elements.forEach((element, key) => excluded.has(key) || elements.set(key, element));
        complete &&= fromSource?.complete ?? false;
      }
    }
    const hasKey = columns.some((column) => column !== "*" && column.key);
    if (hasKey) {
      elements.forEach((element, key) => element?.key && elements.set(key, { ...element, key: undefined }));
    }
    for (const column of columns) {
      if (column === "*") continue;
      const name = column.as ?? (column.ref && segmentName(column.ref[column.ref.length - 1]));
      // `author.{ name }` adds elements that are named after those of the target
      if (column.inline || name === undefined) complete = false;
      else elements.set(name, this.columnElement(column, select, sources, hasKey));
    }
    return { elements, complete };
  }

  private columnElement(
    column: Column,
    select: Select,
    sources: Map<string, string | undefined>,
    hasKey: boolean,
  ): Element | undefined {
    if (!column.ref || column.param) return { key: column.key, ...column.cast };
    const { alias, path } = this.locate(column.ref, sources);
    const element = select.mixin?.[segmentName(path[0])] ?? this.elementAt(sources.get(alias ?? ""), path);
    if (!element) return undefined;
    // Without an explicit key, a view takes the keys of its source
    const key = hasKey ? column.key : element.key && path.length === 1;
    return { ...element, key, ...column.cast };
  }

  /** The sources of a query by alias, with the name of the entity if the source is one. */
  sourcesOf(select: Select): Map<string, string | undefined> {
    const sources = new Map<string, string | undefined>();
    const visit = ({ ref, as, args }: Source): void => {
      args?.forEach(visit);
      if (args) return;
      const alias = as ?? (ref && segmentName(ref[ref.length - 1]).split(".").pop());
      if (alias !== undefined) sources.set(alias, ref && this.entityAt(ref));
    };
    if (select.from) visit(select.from);
    return sources;
  }

  /** The entity that `from Books` or `from Books:author` reads. */
  private entityAt([first, ...path]: Ref): string | undefined {
    if (!path.length) return segmentName(first);
    const target = this.elementAt(segmentName(first), path);
    return typeof target?.target === "string" ? target.target : undefined;
  }

  /** Finds the source that a reference in a query points to. */
  locate(ref: Ref, sources: Map<string, string | undefined>): SourcePath {
    const first = segmentName(ref[0]);
    if (ref.length > 1 && sources.has(first)) return { alias: first, path: ref.slice(1) };
    if (sources.size === 1) return { alias: [...sources.keys()][0], path: ref };
    const owner = [...sources].find(([, source]) => source !== undefined && this.elementsOf(source)?.elements.has(first));
    return { alias: owner?.[0], path: ref };
  }

  /** The element at the end of a path that starts at an entity, with its type followed. */
  elementAt(entity: string | undefined, path: Ref): Element | undefined {
    let elements = entity === undefined ? undefined : this.elementsOf(entity)?.elements;
    let element: Element | undefined;
    for (const segment of path) {
      const next = elements?.get(segmentName(segment));
      element = next && this.typeOf(next);
      elements = element && this.childrenOf(element);
    }
    return element;
  }

  /** The elements that a path can go on to: those of a structure or of an association's target. */
  childrenOf(element: Element): Elements | undefined {
    if (typeof element.target === "string") return this.elementsOf(element.target)?.elements;
    const elements = element.elements ?? element.target?.elements;
    return elements && new Map(Object.entries(elements));
  }

  /**
   * The element with the properties of its type, such as `target` for `type Ref : Association to
   * Books` or `notNull` for `type Code : String not null`. Undefined when a type is in another file.
   */
  typeOf(element: Element): Element | undefined {
    const { type, ...own } = element;
    if (type === undefined || (typeof type === "string" && type.startsWith("cds."))) return element;
    if (this.following.has(element)) return undefined;
    this.following.add(element);
    const base = typeof type === "string" ? this.typeNamed(type) : this.elementAt(type.ref[0], type.ref.slice(1));
    this.following.delete(element);
    return base && { ...base, key: undefined, ...own };
  }

  private typeNamed(name: string): Element | undefined {
    const definition = this.find(name);
    const type = definition && this.typeOf(definition);
    const known = this.elementsOf(name);
    if (!type || !known?.complete) return undefined;
    const elements = [...known.elements].flatMap(([key, element]) => (element ? [[key, element]] : []));
    return elements.length ? { ...type, elements: Object.fromEntries(elements) } : type;
  }

  /**
   * The columns behind an element, as paths below it: `[["ID"]]` for a managed association,
   * `[["street"], ["city"]]` for a structure and `[[]]` for a plain element. Undefined when the
   * file doesn't show them.
   */
  columnPaths(element: Element | undefined, depth = 0): string[][] | undefined {
    const type = element && this.typeOf(element);
    if (!type || depth > 10) return undefined; // a key or structure that contains itself
    if (type.target !== undefined) {
      if (type.on || isToMany(type)) return [];
      const children = this.childrenOf(type);
      const keys: Ref[] | undefined = type.keys?.map(({ ref }) => ref) ?? this.keysOf(type.target)?.map((key) => [key]);
      return children && keys && this.pathsBelow(keys, (name) => children.get(name), depth);
    }
    if (!type.elements) return [[]];
    const elements = type.elements;
    const names = Object.keys(elements).map((name) => [name]);
    return this.pathsBelow(names, (name) => elements[name], depth);
  }

  private pathsBelow(
    refs: Ref[],
    find: (name: string) => Element | undefined,
    depth: number,
  ): string[][] | undefined {
    const paths: string[][] = [];
    for (const ref of refs) {
      const names = ref.map(segmentName);
      const below = ref.length === 1 ? this.columnPaths(find(names[0]), depth + 1) : [[]];
      if (!below) return undefined;
      paths.push(...below.map((rest) => [...names, ...rest]));
    }
    return paths;
  }

  /** The names of the key elements, or undefined when the file doesn't show the key. */
  keysOf(target: Element["target"]): string[] | undefined {
    if (typeof target !== "string") return undefined;
    const known = this.elementsOf(target);
    if (!known?.complete) return undefined;
    const keys = [...known.elements].filter(([, element]) => element?.key).map(([name]) => name);
    return keys.length ? keys : undefined;
  }
}

/** The SELECTs of a view or projection. A UNION has several; the first one names the elements. */
export function selectsOf(definition: Definition): Select[] {
  const visit = ({ SELECT, SET }: Query): Select[] => (SELECT ? [SELECT] : (SET?.args ?? []).flatMap(visit));
  if (definition.projection) return [definition.projection];
  return definition.query ? visit(definition.query) : [];
}

export function segmentName(segment: RefSegment): string {
  return typeof segment === "string" ? segment : segment.id;
}

export function isToMany({ cardinality }: Element): boolean {
  return cardinality?.max !== undefined && cardinality.max !== 1;
}

/** Adds the elements of `extend address with { … }` to a structured element. */
function extendElement(element: Element | undefined, extension: Element): Element | undefined {
  if (!element) return undefined;
  const elements = { ...element.elements };
  for (const [name, added] of Object.entries(extension.elements ?? {})) {
    const extended = added.kind === "extend" ? extendElement(elements[name], added) : added;
    if (extended) elements[name] = extended;
  }
  return { ...element, elements };
}
