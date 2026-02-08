namespace test;

entity Orders {
    key ID      : UUID;
        OrderNo : String(10);
        price   : Decimal(10, 2);
}

entity NonKeyInGroupBy as
    select from Orders as o {
        key o.ID,
            o.OrderNo,
            sum(o.price) as totalPrice
    }
    group by
        o.ID,
        o.OrderNo;
