import fs from 'fs'
import Ajv from 'ajv'
import { buildCmsConfig } from '../../lib/cms-config'
const schema = JSON.parse(fs.readFileSync('node_modules/@sveltia/cms/schema/sveltia-cms.json', 'utf8'))
const v = new (Ajv as any)({ strict: false, allErrors: true }).compile(schema)
console.log(v(buildCmsConfig({ repo: 'a/b', branch: 'main' })) ? 'schema: valid' : JSON.stringify(v.errors!.slice(0, 8), null, 1))
