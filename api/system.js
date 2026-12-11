import { db } from "hatchable";
export const access = "public";
export default async function(req,res) {
 try {
  if(req.method==="GET"){
   const names=["restaurants","menu","inventory","orders","reviews","suppliers","resources","customers"];
   const queries=[
    "SELECT * FROM restaurants ORDER BY name",
    "SELECT m.*,r.name AS restaurant_name FROM menu_items m JOIN restaurants r ON r.id=m.restaurant_id ORDER BY m.category,m.name",
    "SELECT i.*,s.name AS supplier_name,r.name AS restaurant_name FROM ingredients i JOIN restaurants r ON r.id=i.restaurant_id LEFT JOIN suppliers s ON s.id=i.supplier_id ORDER BY i.name",
    "SELECT o.*,r.name AS restaurant_name,c.name AS customer_name FROM orders o JOIN restaurants r ON r.id=o.restaurant_id LEFT JOIN customers c ON c.id=o.customer_id ORDER BY o.created_at DESC LIMIT 100",
    "SELECT v.*,r.name AS restaurant_name,c.name AS customer_name FROM reviews v JOIN restaurants r ON r.id=v.restaurant_id LEFT JOIN customers c ON c.id=v.customer_id ORDER BY v.created_at DESC",
    "SELECT * FROM suppliers ORDER BY name",
    "SELECT * FROM food_safety_resources ORDER BY title",
    "SELECT * FROM customers ORDER BY name"
   ];
   const data={};
   for(let i=0;i<names.length;i++){const q=await db.query(queries[i]);data[names[i]]=q.rows;}
   const sales=await db.query("SELECT r.name,COALESCE(SUM(o.total),0) AS sales,COUNT(o.id)::int AS order_count FROM restaurants r LEFT JOIN orders o ON o.restaurant_id=r.id AND o.status<>'cancelled' GROUP BY r.id,r.name ORDER BY sales DESC");
   data.sales=sales.rows;return res.json(data);
  }
  if(req.method!=="POST")return res.status(405).json({error:"Method not allowed"});
  const b=req.body||{};
  if(b.action==="order"){
   if(!b.restaurant_id||!Array.isArray(b.items)||!b.items.length)return res.status(400).json({error:"Choose a restaurant and at least one menu item."});
   if(!/^[A-Za-z .'-]{2,80}$/.test(b.customer_name||""))return res.status(400).json({error:"Enter a valid customer name."});
   if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(b.email||""))return res.status(400).json({error:"Enter a valid email."});
   if(!/^[6-9]\d{9}$/.test(b.phone||""))return res.status(400).json({error:"Enter a valid 10-digit Indian mobile number."});
   if(b.items.some(x=>!Number.isInteger(Number(x.quantity))||Number(x.quantity)<1||Number(x.quantity)>20))return res.status(400).json({error:"Quantity must be between 1 and 20."});
   const restaurant=await db.query("SELECT id FROM restaurants WHERE id=$1",[b.restaurant_id]);
   if(!restaurant.rowCount)return res.status(404).json({error:"Restaurant not found."});
   const c=await db.query("INSERT INTO customers(name,email,phone) VALUES($1,$2,$3) ON CONFLICT(email) DO UPDATE SET name=EXCLUDED.name,phone=EXCLUDED.phone RETURNING id",[b.customer_name.trim(),b.email.toLowerCase(),b.phone]);
   const ids=b.items.map(x=>x.menu_item_id);
   const menu=await db.query("SELECT id,name,price,available FROM menu_items WHERE restaurant_id=$1 AND id=ANY($2::uuid[])",[b.restaurant_id,ids]);
   if(menu.rows.length!==ids.length||menu.rows.some(x=>!x.available))return res.status(409).json({error:"One or more menu items are unavailable."});
   const stock=[];
   for(const m of menu.rows){
    const qty=Number(b.items.find(x=>x.menu_item_id===m.id).quantity);
    const needs=await db.query("SELECT i.id,i.name,i.quantity,mi.quantity AS per_item FROM menu_ingredients mi JOIN ingredients i ON i.id=mi.ingredient_id WHERE mi.menu_item_id=$1",[m.id]);
    for(const n of needs.rows)if(Number(n.quantity)<Number(n.per_item)*qty)return res.status(409).json({error:"Insufficient stock: "+n.name+". Order not processed."});
    stock.push({m,qty,needs:needs.rows});
   }
   const subtotal=stock.reduce((s,x)=>s+Number(x.m.price)*x.qty,0),tax=Number((subtotal*.05).toFixed(2)),total=Number((subtotal+tax).toFixed(2));
   const o=await db.query("INSERT INTO orders(restaurant_id,customer_id,subtotal,tax,total,status) VALUES($1,$2,$3,$4,$5,'placed') RETURNING id,created_at,total",[b.restaurant_id,c.rows[0].id,subtotal,tax,total]);
   for(const x of stock){
    await db.query("INSERT INTO order_items(order_id,menu_item_id,item_name,quantity,unit_price,line_total) VALUES($1,$2,$3,$4,$5,$6)",[o.rows[0].id,x.m.id,x.m.name,x.qty,x.m.price,Number(x.m.price)*x.qty]);
    for(const n of x.needs)await db.query("UPDATE ingredients SET quantity=quantity-($1::numeric*$2::numeric),updated_at=now() WHERE id=$3",[x.qty,n.per_item,n.id]);
   }
   return res.status(201).json({message:"Order placed.",order_id:o.rows[0].id,subtotal,tax,total});
  }
  if(b.action==="review"){
   if(!b.restaurant_id||!Number.isInteger(Number(b.rating))||Number(b.rating)<1||Number(b.rating)>5||typeof b.review_text!=="string"||b.review_text.trim().length<8)return res.status(400).json({error:"Provide a 1–5 rating and feedback of at least 8 characters."});
   if(!/^[A-Za-z .'-]{2,80}$/.test(b.customer_name||"")||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(b.email||""))return res.status(400).json({error:"Enter a valid name and email."});
   const c=await db.query("INSERT INTO customers(name,email,phone) VALUES($1,$2,$3) ON CONFLICT(email) DO UPDATE SET name=EXCLUDED.name RETURNING id",[b.customer_name.trim(),b.email.toLowerCase(),b.phone||"0000000000"]);
   const v=await db.query("INSERT INTO reviews(restaurant_id,customer_id,rating,review_text) VALUES($1,$2,$3,$4) RETURNING id",[b.restaurant_id,c.rows[0].id,Number(b.rating),b.review_text.trim()]);
   return res.status(201).json({message:"Feedback saved.",id:v.rows[0].id});
  }
  if(b.action==="restock"){
   const q=Number(b.quantity);if(!b.ingredient_id||!Number.isFinite(q)||q<=0||q>10000)return res.status(400).json({error:"Enter a valid restock quantity."});
   const r=await db.query("UPDATE ingredients SET quantity=quantity+$1,updated_at=now() WHERE id=$2 RETURNING id,name,quantity,unit",[q,b.ingredient_id]);
   if(!r.rowCount)return res.status(404).json({error:"Ingredient not found."});return res.json({message:"Inventory updated.",ingredient:r.rows[0]});
  }
  if(b.action==="status"){
   if(!["preparing","ready","completed","cancelled"].includes(b.status))return res.status(400).json({error:"Invalid status."});
   const r=await db.query("UPDATE orders SET status=$1 WHERE id=$2 RETURNING id,status",[b.status,b.order_id]);
   if(!r.rowCount)return res.status(404).json({error:"Order not found."});return res.json({message:"Order updated.",order:r.rows[0]});
  }
  return res.status(400).json({error:"Unknown action."});
 }catch(e){console.log("FoodSafe API error",e);return res.status(500).json({error:"Request failed. Please try again."});}
}