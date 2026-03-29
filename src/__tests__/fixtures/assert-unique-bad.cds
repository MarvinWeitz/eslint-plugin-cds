namespace test;

@assert.unique.byCode  : [code]
@assert.unique.byLocale: [locale]
@assert.unique.byBoth  : [
    code,
    locale
]
entity BadAssertUnique {
    key ID     : UUID;
        code   : String(20);
        locale : String(5) not null;
};
