import assert from "node:assert/strict";
import test from "node:test";
import { activity, nextReview, queueFor, skillTrend } from "../src/app/dashboard/coaching.ts";

test("recall intervals grow and reset across year boundaries",()=>{
  assert.deepEqual(nextReview("2026-12-31",0,true),{due:"2027-01-03",streak:1});
  assert.equal(nextReview("2027-01-03",1,true).due,"2027-01-10");
  assert.equal(nextReview("2027-01-10",2,true).due,"2027-01-24");
  assert.deepEqual(nextReview("2027-01-24",3,false),{due:"2027-01-25",streak:0});
});

test("revision respects saved dates, older cards first",()=>{
  const cards=["a","b","c","d"].map(id=>({id,due:"2026-12-17"}));
  const memory=new Map([["a",{due:"2026-12-18"}],["c",{due:"2026-12-10"}]]);
  assert.deepEqual(queueFor(cards,memory,"2026-12-17").map(c=>c.id),["c","b","d"]);
  assert.equal(queueFor(cards,new Map(),"2026-12-16").length,0);
});

test("only compare the latest two observations per skill",()=>{
  const skills=skillTrend([
    {id:"a", skills:[{name:"SQL",score:8.2},{name:"Testing",score:5}]},
    {id:"b", skills:[{name:" sql ",score:7.1}]},
    {id:"c", skills:[{name:"SQL",score:4}]},
  ]);
  assert.equal(skills.length,2);
  assert.equal(skills[0].change,undefined);
  assert.equal(skills[1].change,1.1);
  assert.equal(skills[1].id,"a");
});

test("activity retains empty days and ignores events outside the local window",()=>{
  assert.deepEqual(activity(["a","b"],["a","a","z"],["a"]),[{day:"a",tasks:2,calls:1},{day:"b",tasks:0,calls:0}]);
});
