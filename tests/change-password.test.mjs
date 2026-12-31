import test from "node:test";
import assert from "node:assert/strict";
import {changePassword} from "../src/app/api/account/change-password.ts";

const user={id:"test",email:"test@example.invalid"};
const body={expectedUser:user.id,password:"original sample",newPassword:"replacement sample"};
function fixture({id=user.id,loginError,updateError}={}){
  const calls=[];
  const auth={
    async signInWithPassword(credentials){
      calls.push("verify");
      assert.deepEqual(credentials,{email:user.email,password:body.password});
      return loginError?{data:{},error:loginError}:{data:{session:{},user:{id}}};
    },
    async updateUser(input){
      calls.push("update");
      assert.deepEqual(input,{current_password:body.password,password:body.newPassword});
      return {data:{user},error:updateError};
    },
    async signOut(options){calls.push(options.scope);}
  };
  return {auth,calls};
}
test("password changes require an eligible account and a distinct new password",async()=>{
  const {auth,calls}=fixture();
  for(const change of [{demo:true},{expectedUser:"other"},{password:""},{newPassword:"short"},{newPassword:body.password}]){
    assert.ok(await changePassword(auth,user,{...body,...change}));
  }
  assert.deepEqual(calls,[]);
});
test("failed password or wrong identity never updates the account",async()=>{
  for(const [options,issue] of [[{loginError:{code:"invalid_credentials"}},"pwWrong"],[{loginError:{status:429}},"authLimit"],[{id:"other"},"authUnverified"]]){
    const {auth,calls}=fixture(options);
    assert.equal(await changePassword(auth,user,body),issue);
    assert.deepEqual(calls,options.id?["verify","local"]:["verify"]);
  }
});
test("password change uses a fresh verified session and closes it even on rejection",async()=>{
  for(const [updateError,issue] of [[undefined,null],[{code:"weak_password"},"pwWeak"],[{status:500},"pwFailed"]]){
    const {auth,calls}=fixture({updateError});
    assert.equal(await changePassword(auth,user,body),issue);
    assert.deepEqual(calls,["verify","update","local"]);
  }
});
