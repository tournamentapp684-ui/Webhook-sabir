const admin = require("firebase-admin");


if (!admin.apps.length) {

    const serviceAccount = require("../firebase-key.json");


    admin.initializeApp({

        credential: admin.credential.cert(serviceAccount),

        databaseURL: "https://sabir-yt4-615fb-default-rtdb.firebaseio.com/"

    });

}


const db = admin.database();





async function sendPaymentEmail(
    userEmail,
    userName,
    amount,
    status,
    txnRef
) {

    try {

        const response = await fetch(
            "https://szbattle-mail-bot.vercel.app/",
            {

                method: "POST",

                headers: {
                    "Content-Type": "application/json"
                },

                body: JSON.stringify({

                    email: userEmail,

                    username: userName,

                    amount: amount,

                    status: status

                })

            }
        );


        const result = await response.text();


        console.log(
            "Email Bot Response:",
            result
        );


    } catch(error) {


        console.log(
            "Email Bot Error:",
            error
        );


    }

}







module.exports = async (req, res) => {


    if (req.method !== "POST") {

        return res.status(405).json({

            message: "Only POST allowed"

        });

    }



    try {


        const data = req.body;


        console.log("========== ZAPUPI WEBHOOK ==========");
        console.log(data);
        console.log("====================================");



        const orderId = data.order_id;


        const zapAmount = Number(
            data.pay_amount || data.amount
        );


        const status = data.status;



        if (!orderId || !zapAmount) {

            return res.status(400).json({

                message: "Missing order_id or amount"

            });

        }





        const snapshot = await db
            .ref("deposits")
            .orderByChild("txnRef")
            .equalTo(orderId)
            .once("value");




        if (!snapshot.exists()) {


            console.log(
                "Deposit not found:",
                orderId
            );


            return res.status(200).json({

                message: "Deposit not found"

            });

        }





        const deposits = [];


        snapshot.forEach((child)=>{

            deposits.push({

                ref: child.ref,

                data: child.val()

            });

        });






        for (const item of deposits) {


            const deposit = item.data;



            if (deposit.coinsAdded === true) {


                console.log(
                    "Already credited:",
                    orderId
                );


                continue;

            }





            const firebaseAmount = Number(
                deposit.amount
            );





            if (firebaseAmount !== zapAmount) {


                await item.ref.update({

                    status: "failed",

                    failureReason:
                    "Amount mismatch",

                    verifiedAt:
                    Date.now()

                });



                console.log(
                    "Amount mismatch"
                );


                continue;

            }









            // SUCCESS PAYMENT

            if (status === "Success") {




                await item.ref.update({

                    status: "completed",

                    txn_id:
                    data.txn_id || "",

                    utr:
                    data.utr || "",

                    paidAmount:
                    zapAmount,

                    verifiedAt:
                    Date.now()

                });








                const userId = deposit.userId;



                if (userId) {


                    const userRef = db.ref(
                        "users/" + userId
                    );


                    const userSnapshot =
                    await userRef.once("value");



                    const userData =
                    userSnapshot.val() || {};



                    const oldBalance =
                    Number(userData.balance || 0);




                    await userRef.update({

                        balance:
                        oldBalance + zapAmount

                    });





                    console.log(
                        "Balance added:",
                        zapAmount,
                        "User:",
                        userId
                    );



                }







                await item.ref.update({

                    coinsAdded:true

                });





                // SEND SUCCESS EMAIL

                await sendPaymentEmail(

                    deposit.userEmail,

                    deposit.userName,

                    zapAmount,

                    "success",

                    data.txn_id || orderId

                );




            }









            // FAILED PAYMENT

            else if (status === "failed") {



                await item.ref.update({

                    status:"failed",

                    verifiedAt:
                    Date.now()

                });




                console.log(
                    "Payment failed:",
                    orderId
                );





                // SEND FAILED EMAIL

                await sendPaymentEmail(

                    deposit.userEmail,

                    deposit.userName,

                    zapAmount,

                    "failed",

                    data.txn_id || orderId

                );



            }





        }





        return res.status(200).json({

            status:"ok"

        });






    } catch(error) {


        console.log(
            "WEBHOOK ERROR:",
            error
        );



        return res.status(500).json({

            error:error.message

        });


    }


};
