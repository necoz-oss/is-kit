import { CodeBlock } from '@/components/code/code-block';
import {
  GuideArticle,
  GuideCallout,
  GuideHeader,
  GuideList,
  GuideSection
} from '@/components/guides/guide-layout';
import { GuidePager } from '@/components/guides/pager';
import { GuideTable } from '@/components/guides/guide-table';
import { Paragraph } from '@/components/ui/paragraph';
import { TextLink } from '@/components/ui/text-link';
import { GUIDE_PATHS } from '@/constants/guides';
import { API_REFERENCE_PATHS } from '@/lib/api-metadata';
import { createGuideMetadata } from '@/lib/guide-metadata';

export const metadata = createGuideMetadata(GUIDE_PATHS.compareSchemaLibraries);

const COMPARISON_DATE = '2026-12-18';
const MEASUREMENT_README =
  'https://github.com/necoz-oss/is-kit/tree/main/bench/schema-comparison';

const isKitObject = `import { isNumber, isString, safeParse, struct } from 'is-kit';

const isUser = struct({
  id: isNumber,
  name: isString,
});

declare const input: unknown;

const result = safeParse(isUser, input);

if (result.valid) {
  result.value.name.toUpperCase();
  // result.value is the same object that was passed in
}

if (isUser(input)) {
  input.id.toFixed(0);
  // the guard narrows input directly
}`;

const valibotObject = `import * as v from 'valibot';

const User = v.object({
  id: v.number(),
  name: v.string(),
});

declare const input: unknown;

const result = v.safeParse(User, input);

if (result.success) {
  result.output.name.toUpperCase();
  // result.output is a new object without unknown keys
} else {
  result.issues[0].path?.[0]?.key;
  // 'id' or 'name'
}

if (v.is(User, input)) {
  input.id.toFixed(0);
  // v.is is a type predicate over the schema's input type
}`;

const zodObject = `import * as z from 'zod';

const User = z.object({
  id: z.number(),
  name: z.string(),
});

declare const input: unknown;

const result = User.safeParse(input);

if (result.success) {
  result.data.name.toUpperCase();
  // result.data is a new object without unknown keys
} else {
  result.error.issues[0]?.path;
  // for example ['id']
}`;

const filterNarrowing = `import { isString, refineKey } from 'is-kit';

type Contact = {
  id: string;
  email: string | null;
};

declare const contacts: Contact[];

const reachable = contacts.filter(refineKey('email', isString));
// Array<Contact & { email: string }>

reachable.map((contact) => contact.email.toLowerCase());`;

const useTogether = `import { isString, refineKey } from 'is-kit';
import * as z from 'zod';

// Shared contract, for example in a monorepo package used by API and app
const Contact = z.object({
  id: z.string(),
  email: z.string().nullable(),
});

type Contact = z.infer<typeof Contact>;

declare const json: unknown;

// Boundary: Zod parses the payload and reports field paths on failure
const contacts: Contact[] = z.array(Contact).parse(json);

// Inside the app: is-kit narrows the parsed values in ordinary control flow
const reachable = contacts.filter(refineKey('email', isString));

reachable.map((contact) => contact.email.toLowerCase());`;

const standardSchema = `import { isString, struct, toStandardSchema } from 'is-kit';

const userSchema = toStandardSchema(struct({ name: isString }));

const result = userSchema['~standard'].validate({ name: 1 });
// { issues: [{ message: 'Invalid value' }] }`;

export default function CompareZodValibotGuidePage() {
  return (
    <GuideArticle>
      <GuideHeader
        breadcrumbLabel='Compare with Zod and Valibot'
        title='is-kit, Valibot, and Zod: Guard-first and Schema-first Workflows'
        description='Choose the tool that matches the question you are asking at each point in your code, and use them together where both apply.'
      />

      <GuideSection title='The short answer'>
        <Paragraph>
          is-kit, Valibot, and Zod all check <code>unknown</code> values at
          runtime and give TypeScript a type for the values that pass. They
          differ in what they return and what they are designed to produce.
        </Paragraph>
        <GuideTable
          columns={['If you mainly need', 'A good fit']}
          rows={[
            {
              key: 'narrow',
              cells: [
                'Reusable predicates that narrow values in if, filter, and find',
                'is-kit'
              ]
            },
            {
              key: 'refine',
              cells: [
                'Narrowing one property of a value whose type is already known',
                'is-kit (refineKey)'
              ]
            },
            {
              key: 'issues',
              cells: [
                'Field paths and messages for API responses or forms',
                'Valibot or Zod'
              ]
            },
            {
              key: 'transform',
              cells: [
                'Coercion, defaults, or transformed output',
                'Valibot or Zod'
              ]
            },
            {
              key: 'contract',
              cells: [
                'One schema shared as a contract and source of types',
                'Valibot or Zod'
              ]
            }
          ]}
        />
        <Paragraph>
          The tools can share a codebase. A common split is a schema library at
          the API boundary and is-kit guards for narrowing inside the
          application.
        </Paragraph>
      </GuideSection>

      <GuideSection title='Two different workflows'>
        <Paragraph>
          <strong>Guard-first (is-kit).</strong> You compose predicates. Each
          one returns a boolean and acts as a TypeScript type guard, so the
          value you already hold is narrowed in place. Nothing is copied,
          stripped, or converted.
        </Paragraph>
        <Paragraph>
          <strong>Schema-first (Valibot and Zod).</strong> You declare a schema.
          Parsing returns a result with an output value, or a list of issues
          that describe what failed and where. The output can differ from the
          input: unknown object keys are removed by default, and schemas can add
          defaults or transformations.
        </Paragraph>
        <Paragraph>
          Neither approach is a reduced version of the other. They answer
          different questions: &quot;does this value satisfy the
          predicate?&quot; and &quot;what valid output does this input produce,
          and if none, why not?&quot;
        </Paragraph>
      </GuideSection>

      <GuideSection title='The same object, three ways'>
        <Paragraph>
          Each example accepts an object with a numeric <code>id</code> and a
          string <code>name</code>.
        </Paragraph>
        <Paragraph>is-kit:</Paragraph>
        <CodeBlock code={isKitObject} language='ts' />
        <Paragraph>Valibot:</Paragraph>
        <CodeBlock code={valibotObject} language='ts' />
        <Paragraph>Zod:</Paragraph>
        <CodeBlock code={zodObject} language='ts' />
        <Paragraph>
          The examples look similar, but they do not behave identically. These
          differences were checked with is-kit 1.18.0, Valibot 1.6.0, and Zod
          4.6.7:
        </Paragraph>
        <GuideTable
          columns={['Behavior', 'is-kit', 'Valibot', 'Zod']}
          rows={[
            {
              key: 'unknown-keys',
              cells: [
                'Unknown keys in an accepted object',
                'Kept; same object returned',
                'Removed; new object',
                'Removed; new object'
              ]
            },
            {
              key: 'failure',
              cells: [
                'Failure result',
                '{ valid: false }',
                'Issues with paths',
                'Issues with paths'
              ]
            },
            {
              key: 'optional-undefined',
              cells: [
                'Optional key present with value undefined',
                'Rejected by optionalKey(isString)',
                'Accepted by v.optional',
                'Accepted by .optional()'
              ]
            },
            {
              key: 'infinity',
              cells: [
                'Infinity as a number',
                'Rejected by isNumber',
                'Accepted by v.number()',
                'Rejected by z.number()'
              ]
            },
            {
              key: 'predicate',
              cells: [
                'Direct type predicate',
                'Every guard',
                'v.is(schema, value)',
                'No built-in predicate'
              ]
            }
          ]}
        />
        <Paragraph>
          Use <code>struct(schema, {'{ exact: true }'})</code> when an is-kit
          object guard should reject extra keys instead of keeping them. Use{' '}
          <code>isNumberPrimitive</code> when every JavaScript number, including{' '}
          <code>NaN</code> and <code>Infinity</code>, should pass.
        </Paragraph>
      </GuideSection>

      <GuideSection title='Narrowing values you already have'>
        <Paragraph>
          is-kit can narrow one property of a value whose type is already known,
          and the narrowing flows back to the parent type through{' '}
          <code>filter</code>, <code>find</code>, and ordinary branches.
        </Paragraph>
        <CodeBlock code={filterNarrowing} language='ts' />
        <Paragraph>
          Valibot and Zod validate a whole value against a schema and return the
          schema&apos;s output type, so there is no direct equivalent of{' '}
          <code>refineKey</code>. You can describe the narrower shape as a
          second schema, but the result is that schema&apos;s output type, not
          the original <code>Contact</code> type with one property narrowed. See{' '}
          <TextLink href={GUIDE_PATHS.propertyRefinement}>
            refine properties on existing types
          </TextLink>{' '}
          for more patterns.
        </Paragraph>
      </GuideSection>

      <GuideSection title='When a schema-first validator is the better fit'>
        <GuideList>
          <li>
            An API or form must report which field failed and why. Valibot and
            Zod return issues with paths; is-kit returns only{' '}
            <code>{'{ valid: false }'}</code> by design.
          </li>
          <li>
            Input must be coerced, trimmed, defaulted, or transformed before
            use.
          </li>
          <li>
            A schema is the shared contract between services, and other tools
            are generated from it.
          </li>
          <li>Your framework already integrates with a schema library.</li>
        </GuideList>
        <Paragraph>
          These are deliberate non-goals for is-kit, not missing features. See
          the{' '}
          <TextLink href={GUIDE_PATHS.designPrinciples}>
            design principles and non-goals
          </TextLink>
          .
        </Paragraph>
      </GuideSection>

      <GuideSection title='Use them together'>
        <Paragraph>
          Keep the schema library where its parsing model helps, then use is-kit
          on the parsed values. The schema stays the single source of the type;
          the guard only narrows it.
        </Paragraph>
        <CodeBlock code={useTogether} language='ts' />
        <GuideCallout>
          Validate a payload once at the boundary. After that, a guard narrows
          an already typed value; it does not re-validate the whole payload.
        </GuideCallout>
      </GuideSection>

      <GuideSection title='Standard Schema'>
        <Paragraph>
          Valibot and Zod implement{' '}
          <TextLink href='https://standardschema.dev/'>
            Standard Schema
          </TextLink>{' '}
          natively. is-kit provides an adapter,{' '}
          <TextLink href={API_REFERENCE_PATHS.standardSchema}>
            <code>toStandardSchema</code>
          </TextLink>
          , so a guard can be passed to libraries that accept Standard Schema.
        </Paragraph>
        <CodeBlock code={standardSchema} language='ts' />
        <Paragraph>
          The adapter keeps accepted values unchanged and reports a single
          generic issue without a field path. The reverse direction, using a
          Valibot or Zod schema as an is-kit guard, is being investigated in{' '}
          <TextLink href='https://github.com/necoz-oss/is-kit/issues/593'>
            #593
          </TextLink>
          .
        </Paragraph>
      </GuideSection>

      <GuideSection title='Bundle cost'>
        <Paragraph>
          Measured on {COMPARISON_DATE} with is-kit 1.18.0, Valibot 1.6.0, and
          Zod 4.6.7 (both <code>zod</code> and <code>zod/mini</code>). Each
          library uses its documented namespace or named imports. All fixtures
          were bundled with the same settings: esbuild 0.25.0 and Rollup 4.34.0
          with Terser, target ES2020, minified, gzip level 9.
        </Paragraph>
        <Paragraph>
          The numbers are <strong>incremental</strong> gzip size: the fixture
          bundle minus an empty fixture (43 B). Before measuring, the script
          runs every bundle against the same inputs and fails if the libraries
          disagree on which inputs they accept.
        </Paragraph>
        <GuideTable
          columns={['Workload', 'is-kit', 'Valibot', 'Zod Mini', 'Zod']}
          rows={[
            {
              key: 'rollup-string',
              cells: [
                'Rollup: string check',
                '295 B',
                '579 B',
                '2,799 B',
                '18,474 B'
              ]
            },
            {
              key: 'rollup-object',
              cells: [
                'Rollup: object safeParse',
                '888 B',
                '1,018 B',
                '4,212 B',
                '23,472 B'
              ]
            },
            {
              key: 'rollup-nested',
              cells: [
                'Rollup: nested object',
                '903 B',
                '1,165 B',
                '4,749 B',
                '22,239 B'
              ]
            },
            {
              key: 'esbuild-string',
              cells: [
                'esbuild: string check',
                '991 B',
                '678 B',
                '3,017 B',
                '22,083 B'
              ]
            },
            {
              key: 'esbuild-object',
              cells: [
                'esbuild: object safeParse',
                '1,535 B',
                '1,111 B',
                '4,520 B',
                '26,163 B'
              ]
            },
            {
              key: 'esbuild-nested',
              cells: [
                'esbuild: nested object',
                '1,608 B',
                '1,290 B',
                '5,070 B',
                '24,956 B'
              ]
            }
          ]}
        />
        <Paragraph>
          Read these as three small workloads, not a general ranking. With
          esbuild, is-kit retains some unused guard initializers (tracked in{' '}
          <TextLink href='https://github.com/necoz-oss/is-kit/issues/569'>
            #569
          </TextLink>
          ), so Valibot is smaller there. Real applications combine more checks,
          and the gap changes with the bundler, target, and which features you
          use. The fixtures, inputs, and reproduction steps are in{' '}
          <TextLink href={MEASUREMENT_README}>bench/schema-comparison</TextLink>
          .
        </Paragraph>
        <Paragraph>
          For runtime speed and a wider set of libraries, see{' '}
          <TextLink href='https://schemabenchmarks.dev/'>
            Schema Benchmarks
          </TextLink>
          , which includes is-kit and documents its own methodology.
        </Paragraph>
      </GuideSection>

      <GuideSection title='Summary' className='border-t pt-8'>
        <GuideList>
          <li>
            is-kit composes predicates that narrow values in place and never
            change them.
          </li>
          <li>
            Valibot and Zod parse input into output and explain failures with
            paths.
          </li>
          <li>
            Pick a schema library when you need structured issues,
            transformations, or a shared contract.
          </li>
          <li>
            Combine them: parse at the boundary, then narrow with guards inside
            the application.
          </li>
        </GuideList>
      </GuideSection>
      <GuidePager currentHref={GUIDE_PATHS.compareSchemaLibraries} />
    </GuideArticle>
  );
}
