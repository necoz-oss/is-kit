import { ApiReferenceLayout } from '@/components/api-reference/api-reference-layout';
import { CodeBlock } from '@/components/code/code-block';
import { Heading } from '@/components/ui/heading';
import { Paragraph } from '@/components/ui/paragraph';
import { Stack } from '@/components/ui/stack';
import { API_REFERENCE_PATHS, createApiMetadata } from '@/lib/api-metadata';

export const metadata = createApiMetadata(API_REFERENCE_PATHS.recordOf);

const sample = `import { recordOf, isString, isNumber } from 'is-kit';

const isStringNumberRecord = recordOf(isString, isNumber);
isStringNumberRecord({ a: 1, b: 2 }); // true
isStringNumberRecord({ a: 'x' }); // false

declare const input: unknown;
declare const key: string;
if (isStringNumberRecord(input) && Object.hasOwn(input, key)) {
  const value = input[key];
  // value may still be an inherited Object.prototype member in the type,
  // so narrow it before treating it as a validated number entry.
  if (typeof value === 'number') value.toFixed();
}`;

export default function RecordOfPage() {
  return (
    <ApiReferenceLayout currentHref={API_REFERENCE_PATHS.recordOf}>
      <Stack variant='section' gap='md'>
        <Stack gap='xs'>
          <Heading variant='h1'>recordOf</Heading>
          <Paragraph>
            Guard for plain-object records with guards for keys and values. The
            key guard limits which keys may be present; it does not require
            every key represented by its type. Every own string-keyed property
            is validated, including non-enumerable properties.
          </Paragraph>
          <Paragraph>
            Inherited Object.prototype members are not validated as record
            entries. With a broad string key guard, the narrowed value type
            includes those inherited values, so dynamic access such as
            record[key] is not promised to be a validated entry. Check
            Object.hasOwn(record, key) and narrow the value before using it as
            an entry. Literal keys that overlap Object.prototype, such as
            toString, include the inherited value in their type; other literal
            keys keep their precise guarded value type and subset semantics.
            Null-prototype records remain supported and have no inherited
            members, although the narrowed type stays conservative.
          </Paragraph>
        </Stack>
        <CodeBlock code={sample} language='ts' />
      </Stack>
    </ApiReferenceLayout>
  );
}
