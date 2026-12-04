# Regenerates the code lists in this folder from ANAF's XSD and Schematron.
# Run from the repo root: python3 docs/etransport/reference-data/build_from_anaf.py
import re, json, sys
X = 'docs/etransport/anaf-reference/schema_ETR_v2_20230126.xsd'
S = 'docs/etransport/anaf-reference/eTransport-validation_v2.0.2_20240812.sch'
OUT = 'docs/etransport/reference-data'
xsd = open(X, encoding='utf-8').read()
sch = open(S, encoding='utf-8').read()
def norm(t): return re.sub(r'\s+', ' ', t).strip()
def doc_before(typename):
    i = xsd.index('<xs:simpleType name="%s">' % typename)
    j = xsd.rfind('<xs:documentation>', 0, i); k = xsd.index('</xs:documentation>', j)
    return norm(xsd[j+18:k])
def enum(typename):
    m = re.search(r'<xs:simpleType name="%s">(.*?)</xs:simpleType>' % typename, xsd, re.S)
    return re.findall(r'value="([^"]+)"', m.group(1))
def pairs(text):
    return [(c, n.strip()) for c, n in re.findall(r'"([0-9A-Z]+)"\s*([^"]*)', text)]
eu = re.findall(r"'([A-Z]{2})'", re.search(r'ISO-3166-EU-CODES" value="\(([^)]*)\)', sch).group(1))
SRC = 'ANAF schema_ETR_v2_20230126.xsd (codes = xs:enumeration, names = xs:documentation)'
def save(name, items, extra=None):
    d = {'source': SRC, **(extra or {}), 'items': items}
    json.dump(d, open(f'{OUT}/{name}.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
report = []
for name, t in [('operation-types','CodTipOperatiuneType'),('counties','CodJudetType'),('border-crossings','CodPtfType'),
                ('customs-offices','CodBirouVamalType'),('confirmation-types','TipConfirmareType'),
                ('countries','CodTaraType'),('document-types','TipDocumentType')]:
    codes = enum(t); names = dict(pairs(doc_before(t)))
    items = []
    for c in codes:
        it = {'code': c, 'name': names.get(c)}
        if name == 'operation-types':
            a, _, r = it['name'].partition(' - '); it = {'code': c, 'abbr': a, 'name': r}
        if name == 'border-crossings':
            m = re.match(r'(.*)\((\w+|-)\)$', it['name']); it = {'code': c, 'name': m.group(1).strip(), 'neighbour': None if m.group(2)=='-' else m.group(2)}
        if name == 'customs-offices':
            m = re.match(r'(.*)\(([\w-]+)\)$', it['name']); it = {'code': c, 'name': m.group(1).strip(), 'eori_office': None if m.group(2)=='-' else m.group(2)}
        if name == 'countries':
            it['name'] = re.sub(r'\s*\(UE\)$', '', it['name'] or '') or None; it['eu'] = c in eu
        items.append(it)
    missing = [c for c in codes if c not in names]
    report.append(f'{name}: {len(codes)} codes, unnamed={missing}')
    save(name, items, {'eu_list_source': S.split('/')[-1] + ' ISO-3166-EU-CODES'} if name=='countries' else None)
# purpose codes per operation type
doc = doc_before('CodScopOperatiuneType'); allowed = {}; names = {}
for part in re.split(r'- pentru codTipOperatiune = ', doc)[1:]:
    op = re.match(r'"(\d+)"', part).group(1); body = part.split(':', 1)[1]
    ps = pairs(body); allowed[op] = [c for c, _ in ps]; names.update({c: n for c, n in ps})
save('purpose-codes', [{'code': c, 'name': names[c]} for c in sorted(names, key=int)], {'allowed_by_operation_type': allowed})
report.append(f'purpose-codes: {len(names)} codes, xsd enum={len(enum("CodScopOperatiuneType"))}, ops={sorted(allowed)}')
print('\n'.join(report)); print('EU:', eu)
