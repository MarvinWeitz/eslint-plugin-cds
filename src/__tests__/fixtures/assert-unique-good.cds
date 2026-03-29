namespace test;

@assert.unique.byCode  : [code]
@assert.unique.byLocale: [locale]
@assert.unique.byBoth  : [
    code,
    locale
]
entity GoodAssertUnique {
    key ID     : UUID;
        code   : String(20) not null;
        locale : String(5) not null;
};
