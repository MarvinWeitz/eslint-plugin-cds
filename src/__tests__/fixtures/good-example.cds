namespace test;

entity Orders {
    key ID      : UUID;
    key OrderNo : String(10);
        price   : Decimal(10, 2);
}

entity GoodExample as
    select from Orders as o {
        key o.ID,
        key o.OrderNo,
            sum(o.price) as totalPrice
    }
    group by
        o.ID,
        o.OrderNo;
